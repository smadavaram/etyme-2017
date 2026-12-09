// Runs the saved screen walks (decision 187) against a LOCAL app and a LOCAL
// database only. Never production, never a shared database.
//
//   DATABASE_URL=postgresql://...@localhost:5432/etyme_walks \
//     node scripts/verify/local-walk-setup.mjs [--fresh] [--port=3100] [--only=walk-bill,walk-i9]
//
// What it does, in order:
//   1. Refuses unless every host in DATABASE_URL (the authority and any
//      host= / hostaddr= query parameter) is localhost, 127.0.0.1 or ::1.
//   2. --fresh drops and recreates that local database, pushes the schema and
//      runs the repo seed (prisma/seed.ts). Without --fresh it seeds only when
//      the database holds no company.
//   3. SETUP (decision 187: the world before the walk, never inside it): one
//      seat per role signs in with a password. The seeded addresses sit on
//      reserved domains (.example), which the password door refuses by design
//      (demo seats open from the demo page), so each chosen seat's address is
//      moved to the same name on .localhost, a domain nobody can register.
//      A role the seed never filled gets a new seat at its seeded company.
//      Every password is generated here, held in memory, and never printed
//      or written to a file.
//   4. Picks each walk's record by its state in the seeded world (never "the
//      first row" of an unordered list), starts `next start` on the local
//      database (run `next build` first), and runs each walk with the seats
//      and ids in the child's environment only.
import { spawn, execSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const LOCAL = new Set(['localhost', '127.0.0.1', '::1', '[::1]'])

/** True only when every host the URL names is this machine. */
export function localOnly(raw) {
  if (!raw) return { ok: false, why: 'DATABASE_URL is not set' }
  let u
  try { u = new URL(raw) } catch { return { ok: false, why: 'DATABASE_URL does not parse' } }
  if (!/^postgres(ql)?:$/.test(u.protocol)) return { ok: false, why: `not a Postgres URL (${u.protocol})` }
  const hosts = [u.hostname]
  for (const [k, v] of u.searchParams) {
    if (/^(host|hostaddr)$/i.test(k)) hosts.push(...v.split(','))
  }
  for (const h of hosts) {
    const name = h.trim().toLowerCase().replace(/:\d+$/, '')
    if (!LOCAL.has(name)) return { ok: false, why: `host ${name || '(empty)'} is not this machine` }
  }
  return { ok: true }
}

const argv = Object.fromEntries(process.argv.slice(2).map((a) => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); return m ? [m[1], m[2] ?? true] : [a, true] }))
const DB = process.env.DATABASE_URL
const gate = localOnly(DB)
if (!gate.ok) { console.error(`refused: ${gate.why}. The walks run only against a local database.`); process.exit(2) }

const PORT = Number(argv.port ?? 3100)
const BASE = `http://localhost:${PORT}`
const ROOT = new URL('../../', import.meta.url).pathname
const env0 = { ...process.env, DATABASE_URL: DB }

if (argv.fresh) {
  const u = new URL(DB)
  const name = u.pathname.replace(/^\//, '')
  if (!/^[a-z0-9_]+$/i.test(name) || /^(postgres|template[01])$/i.test(name)) { console.error(`refused: will not drop ${name}`); process.exit(2) }
  const admin = new URL(DB); admin.pathname = '/postgres'
  execSync(`psql "$ADMIN" -q -c "drop database if exists ${name} with (force)" -c "create database ${name}"`, { env: { ...env0, ADMIN: admin.toString() }, stdio: 'inherit' })
  execSync('npx prisma db push --skip-generate --accept-data-loss', { cwd: ROOT, env: env0, stdio: 'ignore' })
}

const { PrismaClient } = await import('@prisma/client')
const prisma = new PrismaClient({ datasources: { db: { url: DB } } })
if ((await prisma.company.count()) === 0) {
  console.log('setup: seeding the local database with prisma/seed.ts')
  execSync('npx tsx prisma/seed.ts', { cwd: ROOT, env: env0, stdio: 'ignore' })
}

const argon2 = await import('argon2')
const secrets = {}
const localAddress = (email) => email.replace(/\.(example|invalid|local)$/i, '.localhost')

async function company(name) { return prisma.company.findFirstOrThrow({ where: { name }, select: { id: true, name: true } }) }
async function role(companyId, name) { return prisma.role.findFirstOrThrow({ where: { companyId, name }, select: { id: true } }) }

/** SETUP: a seat that signs in with a password. Reuses the seeded holder of the role where there is one. */
async function seat(key, companyName, roleName, fallbackLocal, personEmail = null) {
  const c = await company(companyName)
  const r = await role(c.id, roleName)
  let person = personEmail
    ? await prisma.person.findFirst({ where: { primaryEmail: { in: [personEmail, localAddress(personEmail)] } } })
    : (await prisma.context.findFirst({ where: { companyId: c.id, roleId: r.id, type: 'EMPLOYEE' }, orderBy: { grantedAt: 'asc' }, select: { person: true } }))?.person
  if (!person) {
    const domain = (await prisma.person.findFirst({ where: { contexts: { some: { companyId: c.id, type: 'EMPLOYEE' } }, primaryEmail: { contains: '.example' } }, select: { primaryEmail: true } }))?.primaryEmail.split('@')[1] ?? 'walk.example'
    const email = localAddress(`${fallbackLocal}@${domain}`)
    person = await prisma.person.upsert({ where: { primaryEmail: email }, update: {}, create: { name: `Walk ${roleName}`, primaryEmail: email } })
  }
  const has = await prisma.context.findFirst({ where: { personId: person.id, companyId: c.id, roleId: r.id } })
  if (!has && personEmail === null) await prisma.context.create({ data: { personId: person.id, companyId: c.id, roleId: r.id, type: 'EMPLOYEE' } })
  const email = localAddress(person.primaryEmail)
  const password = randomBytes(18).toString('base64url')
  await prisma.person.update({ where: { id: person.id }, data: { primaryEmail: email, emailVerifiedAt: person.emailVerifiedAt ?? new Date(), passwordHash: await argon2.hash(password, { type: argon2.argon2id }) } })
  await prisma.signInFailure.deleteMany({ where: { email } })
  secrets[`WALK_${key}_EMAIL`] = email
  secrets[`WALK_${key}_PASSWORD`] = password
  return person.id
}

// SETUP: one seat per role.
await seat('OWNER', 'Tecwyn Inc.', 'Owner', 'walk.owner')
await seat('AR', 'Tecwyn Inc.', 'Accounts Receivable', 'walk.ar')
await seat('PAYROLL', 'Tecwyn Inc.', 'AP & Payroll', 'walk.payroll')
await seat('CONTRACT_MANAGER', 'Tecwyn Inc.', 'Contract Manager', 'walk.contracts')
await seat('HR', 'Tecwyn Inc.', 'HR', 'walk.hr')
await seat('AP', 'Talvern Medical', 'AP Clerk', 'walk.ap')
await seat('PROCUREMENT', 'Talvern Medical', 'Indirect Procurement', 'walk.procurement')
await seat('HIRING_MANAGER', 'Talvern Medical', 'Hiring Manager', 'walk.hm')

// The worker: the person whose week is open, signed in as herself.
const openWeek = await prisma.timesheet.findFirstOrThrow({ where: { status: 'OPEN' }, orderBy: { periodStart: 'desc' }, select: { id: true, person: { select: { primaryEmail: true } } } })
await seat('WORKER', 'Tecwyn Inc.', 'Owner', null, openWeek.person.primaryEmail)

// Staff: Etyme's own address, staff by ETYME_STAFF_EMAILS on the local app only.
const staffEmail = 'walk.staff@etyme.localhost'
{
  const password = randomBytes(18).toString('base64url')
  await prisma.person.upsert({ where: { primaryEmail: staffEmail }, update: { passwordHash: await argon2.hash(password, { type: argon2.argon2id }), emailVerifiedAt: new Date() }, create: { name: 'Walk Staff', primaryEmail: staffEmail, emailVerifiedAt: new Date(), passwordHash: await argon2.hash(password, { type: argon2.argon2id }) } })
  secrets.WALK_STAFF_EMAIL = staffEmail
  secrets.WALK_STAFF_PASSWORD = password
}

// The records, each picked by its state.
const tecwyn = await company('Tecwyn Inc.')
const draft = await prisma.sellContract.findFirstOrThrow({ where: { companyId: tecwyn.id, state: 'DRAFT' }, orderBy: { id: 'asc' }, select: { id: true, personId: true } })
const toSend = await prisma.invoice.findFirstOrThrow({ where: { status: { in: ['DRAFT', 'ISSUED'] }, submittedAt: null }, orderBy: { number: 'desc' }, select: { id: true } })
// SETUP: the seed's open submissions all sit on the supplier's own copies of jobs, which a client's
// hiring manager never reads, so one interviewed person is put forward on a job the client itself raised.
const talvern = await company('Talvern Medical')
const seen = await prisma.submission.findFirstOrThrow({ where: { status: 'INTERVIEW', toCompanyId: talvern.id }, orderBy: { id: 'asc' } })
const clientJob = await prisma.requirement.findFirstOrThrow({ where: { companyId: talvern.id, status: 'OPEN' }, orderBy: { title: 'asc' }, select: { id: true } })
const { id: _drop, requirementId: _r, submittedAt: _s, ...copy } = seen
const sub = (await prisma.submission.findFirst({ where: { requirementId: clientJob.id, personId: seen.personId }, select: { id: true, person: { select: { name: true } } } }))
  ?? (await prisma.submission.create({ data: { ...copy, requirementId: clientJob.id }, select: { id: true, person: { select: { name: true } } } }))
const run = randomBytes(3).toString('hex')
const dir = mkdtempSync(join(tmpdir(), 'walk-'))
const certificate = join(dir, 'certificate-of-insurance.pdf')
writeFileSync(certificate, '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n')
const day = (d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10)

const records = {
  WALK_BILL_ID: toSend.id,
  WALK_CONTRACT_ID: draft.id,
  WALK_PERSON_ID: draft.personId,
  WALK_SUBMISSION_ID: sub.id,
  WALK_SUBMISSION_NAME: sub.person.name,
  WALK_REQUIREMENT_ID: clientJob.id,
  WALK_SUPPLIER_ID: tecwyn.id,
  WALK_WEEK_ID: openWeek.id,
  WALK_SUPPLIER_INVOICE_NO: `WALK-${run}`,
  WALK_SUPPLIER_NAME: tecwyn.name,
  WALK_CONTRACTOR_NAME: (await prisma.person.findUniqueOrThrow({ where: { id: (await prisma.timesheet.findUniqueOrThrow({ where: { id: openWeek.id } })).personId } })).name,
  WALK_DUE: day(45),
  WALK_AMOUNT: '1000.00',
  WALK_DATE: day(0),
  WALK_RUN_DUE_BY: day(30),
  WALK_PERIOD_START: '2026-11-29',
  WALK_STATEMENT_MONTH: '2026-11',
  WALK_START: day(21),
  WALK_RATE: '95',
  WALK_REASON: 'The client asked for this start date; the agreement is with legal for signature.',
  WALK_DOC: 'U.S. passport',
  WALK_EDITION: '01/20/25',
  WALK_DOC_NUMBER: `X${randomBytes(4).toString('hex').toUpperCase()}`,
  WALK_DOC_EXPIRES: '04/30/2030',
  WALK_FILE: certificate,
  WALK_FROM: day(-1),
  WALK_TO: day(364),
}
await prisma.$disconnect()
console.log('setup: records', JSON.stringify(records))

// The app, on the local database.
const app = spawn('npx', ['next', 'start', '-p', String(PORT)], {
  cwd: ROOT,
  env: { ...env0, NODE_ENV: 'production', NEXTAUTH_URL: BASE, NEXTAUTH_SECRET: randomBytes(32).toString('hex'), ETYME_STAFF_EMAILS: staffEmail },
  stdio: ['ignore', 'ignore', 'ignore'],
  detached: true,
})
const stop = () => { try { process.kill(-app.pid, 'SIGTERM') } catch {} }
process.on('exit', stop)
for (let i = 0; i < 120; i++) {
  const up = await fetch(`${BASE}/login`).then((r) => r.status < 500, () => false)
  if (up) break
  await new Promise((r) => setTimeout(r, 1000))
}

// --exec="<command>" runs one command (a probe) with the seats in its environment instead of the walks.
if (argv.exec) {
  const code = await new Promise((res) => spawn('sh', ['-c', String(argv.exec)], { cwd: ROOT, env: { ...process.env, ...secrets, ...records, WALK_BASE: BASE, DATABASE_URL: '' }, stdio: 'inherit' }).on('close', res))
  stop()
  process.exit(code ?? 1)
}

const ORDER = ['walk-i9', 'walk-insurance', 'walk-activate', 'walk-offer', 'walk-award', 'walk-timesheet', 'walk-bill', 'walk-invoice-receipt', 'walk-payment-run', 'walk-payroll-file', 'walk-statement', 'walk-absorb', 'walk-confirm-payment', 'walk-refund']
const only = argv.only ? String(argv.only).split(',') : ORDER
const verdicts = []
for (const name of ORDER.filter((n) => only.includes(n))) {
  const code = await new Promise((res) => {
    const c = spawn('node', [join(ROOT, 'scripts/verify', `${name}.mjs`), BASE], { cwd: ROOT, env: { ...process.env, ...secrets, ...records, DATABASE_URL: '' }, stdio: ['ignore', 'pipe', 'pipe'] })
    let out = ''
    c.stdout.on('data', (d) => { out += d; process.stdout.write(d) })
    c.stderr.on('data', (d) => process.stderr.write(d))
    c.on('close', (code) => { const m = out.match(/^(GREEN|AMBER|RED)\s+\S+.*$/m); verdicts.push(m ? m[0] : `RED  ${name} · no closing line (exit ${code})`); res(code) })
  })
}
console.log('\n── verdicts ──')
for (const v of verdicts) console.log(v)
stop()
process.exit(0)
