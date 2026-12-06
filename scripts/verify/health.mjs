// Post-deploy: the health page answers, the database is reachable, and it serves the expected commit.
//   node scripts/verify/health.mjs https://www.etyme.com --commit=8b76679
// The surfaces this check opens, read by scripts/feature-map.ts.
export const ROUTES = []
import { args, report } from './lib.mjs'

const a = args()
const r = report('health')
const res = await fetch(`${a.base}/api/health`).catch((e) => ({ ok: false, status: String(e) }))
r.ok('health answers 200', res.status === 200, `status ${res.status}`)
let body = null
try { body = await res.json() } catch { /* not json */ }
const d = body?.data ?? {}
r.ok('database reachable', d.database?.ok === true, d.database?.state)
const live = d.deploy?.commit ?? ''
if (a.commit) r.ok(`serves commit ${a.commit}`, live.startsWith(a.commit), `live ${live.slice(0, 9)}`)
else r.skip('serves the expected commit', `no --commit given; live ${live.slice(0, 9)}`)
r.done()
