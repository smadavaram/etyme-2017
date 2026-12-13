// The seeded world a walk run starts from (decision 187: SETUP, the world before the walk).
// Called only by scripts/verify/local-walk-setup.mjs. Refuses any database not on this machine.
// It receives each seat's password in its environment from the runner, hashes it onto the seat,
// and prints one line of JSON: the seats' addresses and the records the walks act on. It never
// prints, logs or writes a password.
import { execSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { localOnly } from './local-only.mjs'

const argv = Object.fromEntries(process.argv.slice(2).map((a) => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); return m ? [m[1], m[2] ?? true] : [a, true] }))
const DB = process.env.DATABASE_URL
const gate = localOnly(DB)
if (!gate.ok) { console.error(`refused: ${gate.why}. The walk world is built only on a local database.`); process.exit(2) }
const ROOT = new URL('../../', import.meta.url).pathname
const env0 = { ...process.env, DATABASE_URL: DB }

if (argv.fresh) {
  const u = new URL(DB)
  const name = u.pathname.replace(/^\//, '')
  if (!/^[a-z0-9_]+$/i.test(name) || /^(postgres|template[01])$/i.test(name)) { console.error(`refused: will not drop ${name}`); process.exit(2) }
  const admin = new URL(DB); admin.pathname = '/postgres'
  // SETUP: a fresh local database for this run (refused above unless it is on this machine).
  execSync(`psql "$ADMIN" -q -c "drop database if exists ${name} with (force)" -c "create database ${name}"`, { env: { ...env0, ADMIN: admin.toString() }, stdio: 'inherit' })
  execSync('npx prisma db push --skip-generate --accept-data-loss', { cwd: ROOT, env: env0, stdio: 'ignore' })
}

const { PrismaClient } = await import('@prisma/client')
const prisma = new PrismaClient({ datasources: { db: { url: DB } } })
if ((await prisma.company.count()) === 0) {
  console.error('setup: seeding the local database with prisma/seed.ts')
  execSync('npx tsx prisma/seed.ts', { cwd: ROOT, env: env0, stdio: 'ignore' })
}

const argon2 = await import('argon2')
const emails = {}
const localAddress = (email) => email.replace(/\.(example|invalid|local)$/i, '.localhost')

async function company(name) { return prisma.company.findFirstOrThrow({ where: { name }, select: { id: true, name: true } }) }
async function role(companyId, name) { return prisma.role.findFirstOrThrow({ where: { companyId, name }, select: { id: true } }) }

/** SETUP: a seat that signs in with a password. Reuses the seeded holder of the role where there is one. */
async function seat(key, companyName, roleName, fallbackLocal, personEmail = null, own = false) {
  const c = await company(companyName)
  const r = await role(c.id, roleName)
  let person = personEmail
    ? await prisma.person.findFirst({ where: { primaryEmail: { in: [personEmail, localAddress(personEmail)] } } })
    : own ? null : (await prisma.context.findFirst({ where: { companyId: c.id, roleId: r.id, type: 'EMPLOYEE' }, orderBy: { grantedAt: 'asc' }, select: { person: true } }))?.person
  if (!person) {
    const domain = (await prisma.person.findFirst({ where: { contexts: { some: { companyId: c.id, type: 'EMPLOYEE' } }, primaryEmail: { contains: '.example' } }, select: { primaryEmail: true } }))?.primaryEmail.split('@')[1] ?? 'walk.example'
    const email = localAddress(`${fallbackLocal}@${domain}`)
    // SETUP: a seat for a role the seed never filled, at its seeded company.
    person = await prisma.person.upsert({ where: { primaryEmail: email }, update: {}, create: { name: `Walk ${roleName}`, primaryEmail: email } })
  }
  const has = await prisma.context.findFirst({ where: { personId: person.id, companyId: c.id, roleId: r.id } })
  // SETUP: the new seat's role at the company.
  if (!has && personEmail === null) await prisma.context.create({ data: { personId: person.id, companyId: c.id, roleId: r.id, type: 'EMPLOYEE' } })
  const email = localAddress(person.primaryEmail)
  const password = process.env[`WALK_${key}_PASSWORD`]
  if (!password) throw new Error(`WALK_${key}_PASSWORD was not handed to the world script`)
  // SETUP: the seat's address moves to .localhost and takes the runner's password (never printed).
  await prisma.person.update({ where: { id: person.id }, data: { primaryEmail: email, emailVerifiedAt: person.emailVerifiedAt ?? new Date(), passwordHash: await argon2.hash(password, { type: argon2.argon2id }) } })
  // SETUP: a fresh run starts with no failed sign-ins on the seat.
  await prisma.signInFailure.deleteMany({ where: { email } })
  emails[`WALK_${key}_EMAIL`] = email
  return person.id
}

// SETUP: one seat per role.
const ownerId = await seat('OWNER', 'Tecwyn Inc.', 'Owner', 'walk.owner')
await seat('AR', 'Tecwyn Inc.', 'Accounts Receivable', 'walk.ar')
await seat('PAYROLL', 'Tecwyn Inc.', 'AP & Payroll', 'walk.payroll')
await seat('CONTRACT_MANAGER', 'Tecwyn Inc.', 'Contract Manager', 'walk.contracts')
await seat('HR', 'Tecwyn Inc.', 'HR', 'walk.hr')
await seat('AP', 'Talvern Medical', 'AP Clerk', 'walk.ap')
await seat('PROCUREMENT', 'Talvern Medical', 'Indirect Procurement', 'walk.procurement')
await seat('HIRING_MANAGER', 'Talvern Medical', 'Hiring Manager', 'walk.hm')
// The client's Owner: with the AP clerk, the only client role that may approve a payment run (whoApprovesRuns).
// Its own person: the seeded holder may also hold the supplier's Owner seat, whose password must not move.
await seat('CLIENT_OWNER', 'Talvern Medical', 'Owner', 'walk.client-owner', null, true)

// Records are picked by date, never by a fixed calendar day (lead's ruling, 2026-12-10): the seed's
// dates move with today, so a fixed day is a different record on every run.
const DAY = 86400000
const today = new Date(); today.setUTCHours(0, 0, 0, 0)
const iso = (d) => d.toISOString().slice(0, 10)
const sameMonth = (a, b) => a.getUTCFullYear() === b.getUTCFullYear() && a.getUTCMonth() === b.getUTCMonth()
// The worker: the person whose week is open, signed in as herself. The week is one whose days are
// over and that sits inside one billing period, so Save the week can be taken; a week still running
// is rightly refused ("Fri, Dec 11 has not happened yet").
const openFor = { status: 'OPEN', periodEnd: { lt: today } }
const openWeek = (await prisma.timesheet.findMany({ where: openFor, orderBy: { periodStart: 'desc' }, select: { id: true, periodStart: true, periodEnd: true, person: { select: { primaryEmail: true, name: true } } } }))
  .find((t) => sameMonth(t.periodStart, t.periodEnd))
if (!openWeek) throw new Error('The seed holds no open week that is over and inside one month (prisma/seed.ts seeds one).')
await seat('WORKER', 'Tecwyn Inc.', 'Owner', null, openWeek.person.primaryEmail)

// Staff: Etyme's own address, staff by ETYME_STAFF_EMAILS on the local app only.
const staffEmail = 'walk.staff@etyme.localhost'
let staffId = null
{
  const password = process.env.WALK_STAFF_PASSWORD
  if (!password) throw new Error('WALK_STAFF_PASSWORD was not handed to the world script')
  // SETUP: Etyme's own staff address, staff only on the local app.
  staffId = (await prisma.person.upsert({ where: { primaryEmail: staffEmail }, update: { passwordHash: await argon2.hash(password, { type: argon2.argon2id }), emailVerifiedAt: new Date() }, create: { name: 'Walk Staff', primaryEmail: staffEmail, emailVerifiedAt: new Date(), passwordHash: await argon2.hash(password, { type: argon2.argon2id }) }, select: { id: true } })).id
  emails.WALK_STAFF_EMAIL = staffEmail
}
// SETUP: a second staff member, who approves a refund the first asked for (maker-checker, decision 189 rule 6).
const staffEmail2 = 'walk.staff2@etyme.localhost'
{
  const password = process.env.WALK_STAFF2_PASSWORD
  if (!password) throw new Error('WALK_STAFF2_PASSWORD was not handed to the world script')
  await prisma.person.upsert({ where: { primaryEmail: staffEmail2 }, update: { passwordHash: await argon2.hash(password, { type: argon2.argon2id }), emailVerifiedAt: new Date() }, create: { name: 'Walk Staff Two', primaryEmail: staffEmail2, emailVerifiedAt: new Date(), passwordHash: await argon2.hash(password, { type: argon2.argon2id }) } })
  emails.WALK_STAFF2_EMAIL = staffEmail2
}

// The records, each picked by its state.
const tecwyn = await company('Tecwyn Inc.')
const draft = await prisma.sellContract.findFirstOrThrow({ where: { companyId: tecwyn.id, state: 'DRAFT' }, orderBy: { id: 'asc' }, select: { id: true, personId: true } })
const toSend = await prisma.invoice.findFirstOrThrow({ where: { status: { in: ['DRAFT', 'ISSUED'] }, submittedAt: null, invoiceLines: { some: {} } }, orderBy: { number: 'desc' }, select: { id: true } })
// SETUP: the seed's open submissions all sit on the supplier's own copies of jobs, which a client's
// hiring manager never reads, so one interviewed person is put forward on a job the client itself raised.
const talvern = await company('Talvern Medical')
const seen = await prisma.submission.findFirstOrThrow({ where: { status: 'INTERVIEW', toCompanyId: talvern.id }, orderBy: { id: 'asc' } })
const clientJob = await prisma.requirement.findFirstOrThrow({ where: { companyId: talvern.id, status: 'OPEN' }, orderBy: { title: 'asc' }, select: { id: true } })
const { id: _drop, requirementId: _r, submittedAt: _s, ...copy } = seen
const sub = (await prisma.submission.findFirst({ where: { requirementId: clientJob.id, personId: seen.personId }, select: { id: true, person: { select: { name: true } } } }))
  // SETUP: the cloned submission, on the client's own job.
  ?? (await prisma.submission.create({ data: { ...copy, requirementId: clientJob.id }, select: { id: true, person: { select: { name: true } } } }))
// SETUP (decision 175, rule 8): both firms are on Etyme (taken possession of, not shells), and the supplier's
// 60 free days ended long ago (its clock started 90 days back, attributed to the house), so a payment
// settled in the walk earns the 2% flow fee. The seed leaves both as unclaimed shells with no clock.
const ninetyDaysAgo = new Date(Date.now() - 90 * 86400000)
await prisma.company.updateMany({ where: { id: { in: [tecwyn.id, talvern.id] }, claimedAt: null }, data: { claimedAt: ninetyDaysAgo } })
await prisma.company.update({ where: { id: tecwyn.id }, data: { activatedAt: ninetyDaysAgo } })
if (!(await prisma.affiliateAttribution.findUnique({ where: { tenantCompanyId: tecwyn.id } }))) {
  const by = await prisma.context.findFirstOrThrow({ where: { companyId: tecwyn.id }, orderBy: { grantedAt: 'asc' }, select: { personId: true } })
  await prisma.affiliateAttribution.create({ data: { tenantCompanyId: tecwyn.id, affiliateId: null, source: 'HOUSE', activatedAt: ninetyDaysAgo, recordedByPersonId: by.personId } })
}
// The contractor whose latest week the client approved: a receipt for weeks not accepted is refused, rightly.
const contractorName = (await prisma.timesheet.findFirstOrThrow({ where: { status: 'APPROVED', sellContract: { companyId: tecwyn.id, clientCompanyId: talvern.id } }, orderBy: { periodStart: 'desc' }, select: { person: { select: { name: true } } } })).person.name
const run = randomBytes(3).toString('hex')
const dir = mkdtempSync(join(tmpdir(), 'walk-'))
const certificate = join(dir, 'certificate-of-insurance.pdf')
writeFileSync(certificate, '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n')
const day = (d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10)

// The pay period the payroll walk pays: two weeks from a Sunday, over, holding a week the client
// approved for one of the supplier's own W-2 people, paid through payroll. Pressing Calculate on the screen works it out.
const approved = await prisma.timesheet.findFirstOrThrow({ where: { status: 'APPROVED', periodEnd: { lt: today }, sellContract: { companyId: tecwyn.id }, person: { buyCandidacies: { some: { buyContract: { companyId: tecwyn.id, vendorCompanyId: null, contractType: 'W2' } } } } }, orderBy: { periodStart: 'desc' }, select: { periodStart: true } })
const payStart = new Date(approved.periodStart); payStart.setUTCHours(0, 0, 0, 0); payStart.setUTCDate(payStart.getUTCDate() - payStart.getUTCDay())
while (payStart.getTime() + 13 * DAY >= today.getTime()) payStart.setUTCDate(payStart.getUTCDate() - 7)

// The payment run's pay-by day: the latest due day among the client's invoice receipts with lines
// whose supplier's bank the client has already checked; else thirty days out, and the run waits on
// the bank check the hire-to-pay walk records on the screen.
const checked = await prisma.bankCheck.findMany({ where: { payerCompanyId: talvern.id }, select: { remitTo: { select: { companyId: true } } } })
const checkedSuppliers = checked.map((c) => c.remitTo?.companyId).filter(Boolean)
const payable = checkedSuppliers.length
  ? await prisma.vendorBill.findFirst({ where: { companyId: talvern.id, vendorCompanyId: { in: checkedSuppliers }, status: 'RECEIVED', lines: { some: {} } }, orderBy: { dueAt: 'desc' }, select: { dueAt: true } })
  : null
const runDueBy = payable ? iso(payable.dueAt) : day(30)

// Etyme's own invoices to the supplier, for the staff walks (decision 189 rule 6). Each run makes its own
// two, so a second run never finds the first run's already decided. Service invoices, so no paid-through month moves.
// One the supplier's Owner reported paid (staff confirm it against the bank's proof), and one already paid (staff ask
// for a refund of part of it; another person decides that).
const etymeInvoice = (suffix, extra) => ({ number: `ETY-WALK-${run}-${suffix}`, tenantCompanyId: tecwyn.id, kind: 'SERVICE', subtotalCents: 50000, totalCents: 50000, dueAt: new Date(today.getTime() + 15 * DAY), sourceKey: `walk:${run}:${suffix}`, ...extra })
// SETUP: an Etyme invoice the supplier's Owner reported paid, waiting for staff.
const reportedInv = await prisma.etymeInvoice.create({ data: etymeInvoice('R', { status: 'REPORTED', reportedByPersonId: ownerId, reportedAt: new Date(), reportReference: `WIRE-${run}` }), select: { id: true, number: true } })
// SETUP: the Owner's report, kept as history beside the invoice.
await prisma.etymeInvoicePaymentReport.create({ data: { invoiceId: reportedInv.id, reportedByPersonId: ownerId, reference: `WIRE-${run}` } })
// SETUP: an Etyme invoice already paid, which staff may refund in part. Staff confirmed it earlier, so a second
// person is named for the refund's maker-checker.
const paidInv = await prisma.etymeInvoice.create({ data: etymeInvoice('P', { status: 'PAID', paidAt: new Date(today.getTime() - 5 * DAY), payReference: `BANK-${run}`, proofReference: `BANK-${run}`, confirmedByPersonId: staffId, confirmedAt: new Date(today.getTime() - 5 * DAY) }), select: { id: true, number: true } })

// The statement month: the last whole month, so it is closed.
const lastMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1))

const records = {
  WALK_BILL_ID: toSend.id,
  WALK_CONTRACT_ID: draft.id,
  WALK_PERSON_ID: draft.personId,
  WALK_SUBMISSION_ID: sub.id,
  WALK_SUBMISSION_NAME: sub.person.name,
  WALK_REQUIREMENT_ID: clientJob.id,
  WALK_SUPPLIER_ID: tecwyn.id,
  WALK_WEEK_ID: openWeek.id,
  WALK_WORKER_NAME: openWeek.person.name,
  WALK_SUPPLIER_INVOICE_NO: `WALK-${run}`,
  WALK_SUPPLIER_NAME: tecwyn.name,
  WALK_CONTRACTOR_NAME: contractorName,
  WALK_DUE: day(45),
  WALK_AMOUNT: '1000.00',
  WALK_DATE: day(0),
  WALK_RUN_DUE_BY: runDueBy,
  WALK_PERIOD_START: iso(payStart),
  WALK_STATEMENT_MONTH: iso(lastMonth).slice(0, 7),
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
  WALK_ABSORB_CLIENT_NAME: talvern.name,
  WALK_ABSORB_REASON: 'We agreed in the contract to carry this client’s fee for the first year.',
  WALK_REPORTED_INVOICE_ID: reportedInv.id,
  WALK_REPORTED_INVOICE_NO: reportedInv.number,
  WALK_BANK_PROOF: `Bank statement line BANK-${run}-R`,
  WALK_PAID_INVOICE_ID: paidInv.id,
  WALK_PAID_INVOICE_NO: paidInv.number,
  WALK_REFUND_AMOUNT: '25.00',
  WALK_REFUND_REASON: 'Billed for a seat the firm removed before the month began.',
}
await prisma.$disconnect()
process.stdout.write(JSON.stringify({ emails, records, staffEmail: `${staffEmail},${staffEmail2}` }) + '\n')
