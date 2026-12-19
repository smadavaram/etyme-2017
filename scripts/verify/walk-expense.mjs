// Saved screen walk (decision 187): an expense flows through (CLAUDE.md, Money: "An expense is accepted like a week").
// The worker files it on her own page, her employer approves it, the firm above accepts it, it rides on the
// next bill to the client, and the rows exist. Clicks and Saves only: SETUP is the seeded world built by
// scripts/walk-world/local-world.mjs before the walk; this file writes nothing itself (no SETUP or SHORTCUT here).
// A step that cannot be done on the screen stops the walk with the step named, never a shortcut.
// Never production (walk-lib refuses it).
//   node scripts/verify/local-walk-setup.mjs --only=walk-expense
export const ROUTES = ['/dashboard/my-work', '/dashboard/expenses', '/dashboard/invoices', '/api/expenses', '/api/expenses/actions', '/api/expenses/[id]/accept', '/api/invoices/generate', '/api/automation']
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-expense')
const p = w.p
const RUN = Math.random().toString(36).slice(2, 8)
const NOTE = `Flight to the client site, walk ${RUN}`
const AMOUNT = '123.45'
const WORKER = process.env.WALK_WORKER_NAME ?? ''
const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10)
const ctx = {}
let stopped = null

async function as(seat) { await p.context().clearCookies(); return w.signIn(seat) }
const see = (re, t = 20000) => p.getByText(re).first().waitFor({ timeout: t }).then(() => true, () => false)
const getJson = (path) => p.request.get(`${w.a.base}${path}`).then(async (r) => ({ status: r.status(), body: await r.json().catch(() => null) }))
async function mine() {
  const { body } = await getJson('/api/expenses')
  const list = body?.data?.expenses ?? body?.data ?? []
  return (Array.isArray(list) ? list : []).find((e) => String(e.description ?? '').includes(RUN) || JSON.stringify(e.items ?? []).includes(RUN))
}
async function step(name, fn) {
  if (stopped) return
  let ok = false, detail = ''
  try { const r = await fn(); ok = r?.ok === true; detail = r?.detail ?? '' } catch (e) { detail = String(e.message ?? e).split('\n')[0] }
  await w.shot()
  w.r.ok(`expense ${name}`, ok, detail)
  if (!ok) stopped = name
}

await step('1 · the worker files it on her own page', async () => {
  if (!(await as('WORKER'))) return { detail: 'sign-in failed' }
  await w.open('/dashboard/my-work')
  if (!(await see(/File an expense/))) return { detail: 'no "File an expense" section on /dashboard/my-work (your-expense.tsx draws nothing when /api/me/work gives no filing line)' }
  await w.fill('Day you spent it', yesterday)
  await w.fill('Kind', 'Travel')
  await w.fill(/^Amount/, AMOUNT)
  await w.fill('What it was for', NOTE)
  if (!(await w.save(/^Send for approval$/, /Filed|approves it|refused|cannot|not/i, p.locator('section[aria-labelledby="file-an-expense"]')))) return { detail: 'no sentence after Send for approval' }
  const said = await p.locator('section[aria-labelledby="file-an-expense"] p.text-sm').last().innerText().catch(() => '')
  // A worker reads no firm's expense book; the employer's list proves the row in step 2.
  return { ok: /^Filed/.test(said), detail: said || '(nothing)' }
})

await step('2 · her employer approves it', async () => {
  if (!(await as('OWNER'))) return { detail: 'sign-in failed' }
  await w.open('/dashboard/expenses')
  if (!(await w.save(/^Approve all submitted/, /Approved \d+|failed|cannot/i))) return { detail: 'no Approve all submitted button, or no sentence after it' }
  await w.onReload(new RegExp(WORKER || 'APPROVED'))
  const e = await mine()
  ctx.id = e?.id
  ctx.billable = e?.billable
  return { ok: e?.status === 'APPROVED', detail: `status ${e?.status ?? 'not on the employer\'s list'}` }
})

await step('3 · the firm above accepts it', async () => {
  if (!(await as('AP'))) return { detail: 'sign-in failed' }
  await w.open('/dashboard/expenses')
  const e = await mine()
  if (!e) return { detail: `the approved expense is not on the client's Expenses list (the employer's row reads billable=${ctx.billable}: filed as the employer's own cost, and no screen or route lets the employer bill it on)` }
  ctx.chain = e.chain
  const row = p.locator('tr', { hasText: NOTE }).first()
  const scope = (await row.count()) ? row : p
  if (!(await w.save(/^Accept \$/, /accept/i, scope))) return { detail: `no Accept button on the row; it reads: ${JSON.stringify(e.chain ?? {}).slice(0, 300)}` }
  const after = await mine()
  return { ok: /ACCEPT/i.test(JSON.stringify(after?.chain ?? '')), detail: `chain ${JSON.stringify(after?.chain ?? {}).slice(0, 200)}` }
})

await step('4 · it rides on the bill to the client', async () => {
  if (!(await as('AR'))) return { detail: 'sign-in failed' }
  const gen = await getJson('/api/invoices/generate')
  const engagements = gen.body?.data?.engagements ?? []
  const eng = engagements.find((g) => JSON.stringify(g).includes(WORKER))
  if (!eng) return { detail: `the Raise a bill picker offers nothing for ${WORKER}: ${gen.body?.data?.says ?? JSON.stringify(engagements.map((g) => g.label ?? g.name)).slice(0, 300)}` }
  await w.open('/dashboard/invoices')
  const raise = p.getByRole('button', { name: /Raise a bill|New bill|Bill/ }).first()
  if (!(await raise.click({ timeout: 10000 }).then(() => true, () => false))) return { detail: 'no Raise a bill button on /dashboard/invoices' }
  const pick = p.locator('select').filter({ has: p.locator(`option[value="${eng.id}"]`) }).first()
  if (await pick.count()) await pick.selectOption(eng.id)
  const before = Date.now()
  if (!(await w.save(/^(Raise|Raise the bill|Raise bill|Generate)/, /raised|Bill|left off|cannot|not/i))) return { detail: 'no Raise button in the modal' }
  const { body } = await getJson('/api/invoices?limit=50')
  const bills = body?.data?.invoices ?? body?.data ?? []
  for (const b of (Array.isArray(bills) ? bills : []).filter((b) => new Date(b.createdAt ?? 0).getTime() >= before - 60000)) {
    const one = await getJson(`/api/invoices/${b.id}`)
    if (JSON.stringify(one.body).includes(RUN) || JSON.stringify(one.body).includes(ctx.id)) { ctx.billId = b.id; break }
  }
  const toast = await p.locator('.fixed.bottom-6').innerText().catch(() => '')
  return { ok: Boolean(ctx.billId), detail: ctx.billId ? `on bill ${ctx.billId}` : `no new bill carries the expense; the screen said: ${toast.slice(0, 300)}` }
})

await step('5 · the worker is paid it back', async () => {
  // Pay-back is the employer's: through payroll, never a client invoice (lib/expense-billing.ts).
  if (!(await as('PAYROLL'))) return { detail: 'sign-in failed' }
  const e = await mine()
  const said = JSON.stringify(e ?? {})
  const paid = /reimburs|PAID|paid back/i.test(said) && e?.status !== 'APPROVED'
  return { ok: paid, detail: `status ${e?.status}; no payroll, pay file or payment run reads the expense` }
})

await step('6 · the rows exist', async () => {
  if (!(await as('OWNER'))) return { detail: 'sign-in failed' }
  const { body } = await getJson('/api/automation?limit=200')
  const rows = body?.data?.entries ?? []
  const has = (a) => rows.some((r) => r.action === a && JSON.stringify(r).includes(ctx.id ?? '-'))
  const approved = has('EXPENSE_APPROVED')
  return { ok: approved, detail: `EXPENSE_APPROVED ${approved ? 'on' : 'missing from'} the activity log` }
})

if (stopped) w.r.ok('the expense flows through without stopping', false, `stops at: ${stopped}`)
await w.done()
