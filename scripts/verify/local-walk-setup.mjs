// Runs the saved screen walks (decision 187) against a LOCAL app and a LOCAL
// database only. Never production, never a shared database.
//
//   DATABASE_URL=postgresql://...@localhost:5432/etyme_walks \
//     node scripts/verify/local-walk-setup.mjs [--fresh] [--port=3100] [--only=walk-bill,walk-i9]
//
// What it does, in order:
//   1. Refuses unless every host in DATABASE_URL (the authority and any
//      host= / hostaddr= query parameter) is localhost, 127.0.0.1 or ::1.
//   2. scripts/walk-world/local-world.mjs builds the world (SETUP, below). --fresh drops and recreates that local database, pushes the schema and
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
import { spawn, execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { localOnly } from '../walk-world/local-only.mjs'

export { localOnly }

const argv = Object.fromEntries(process.argv.slice(2).map((a) => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); return m ? [m[1], m[2] ?? true] : [a, true] }))
const DB = process.env.DATABASE_URL
const gate = localOnly(DB)
if (!gate.ok) { console.error(`refused: ${gate.why}. The walks run only against a local database.`); process.exit(2) }

const PORT = Number(argv.port ?? 3100)
const BASE = `http://localhost:${PORT}`
const ROOT = new URL('../../', import.meta.url).pathname
const env0 = { ...process.env, DATABASE_URL: DB }

// The seats' passwords: made here, held in memory, handed to the world script and the walks
// through their environment only. Never printed, logged or written to a file.
const SEATS = ['OWNER', 'AR', 'PAYROLL', 'CONTRACT_MANAGER', 'HR', 'AP', 'PROCUREMENT', 'HIRING_MANAGER', 'WORKER', 'STAFF', 'STAFF2', 'CLIENT_OWNER']
const passwords = Object.fromEntries(SEATS.map((k) => [`WALK_${k}_PASSWORD`, randomBytes(18).toString('base64url')]))

const world = JSON.parse(execFileSync('node', [join(ROOT, 'scripts/walk-world/local-world.mjs'), ...(argv.fresh ? ['--fresh'] : [])], { cwd: ROOT, env: { ...env0, ...passwords }, stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim().split('\n').pop())
const secrets = { ...world.emails, ...passwords }
const records = world.records
const staffEmail = world.staffEmail
console.log('setup: records', JSON.stringify(records))


// The app, on the local database.
const app = spawn('npx', ['next', 'start', '-p', String(PORT)], {
  cwd: ROOT,
  env: { ...env0, NODE_ENV: 'production', NEXTAUTH_URL: BASE, NEXTAUTH_SECRET: randomBytes(32).toString('hex'), ETYME_STAFF_EMAILS: staffEmail, ETYME_SECOND_CHECK_KEY: randomBytes(32).toString('base64') },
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

const ORDER = ['walk-candidate-profile', 'walk-candidate-onboarding', 'walk-i9', 'walk-insurance', 'walk-activate', 'walk-offer', 'walk-award', 'walk-timesheet', 'walk-bill', 'walk-invoice-receipt', 'walk-payment-run', 'walk-payroll-file', 'walk-statement', 'walk-absorb', 'walk-confirm-payment', 'walk-refund', 'walk-hire-to-pay', 'walk-payroll-semimonthly', 'walk-expense']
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
