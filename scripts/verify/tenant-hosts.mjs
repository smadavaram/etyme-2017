// Tenant addresses (decision 174): a firm's address opens its own door, an
// address nobody holds says it is not set up, and only www keeps Etyme's home
// page. A tenant address never serves the home page. Read-only.
//   node scripts/verify/tenant-hosts.mjs https://www.etyme.com --second=<slug>
// The second live tenant's slug comes from --second or VERIFY_SECOND_TENANT,
// never from the repository. Against a local server, the host is sent as a
// header (http://localhost:3000 --platform=etyme.com).
// The surfaces this check opens, read by scripts/feature-map.ts.
export const ROUTES = ['/site/[slug]']
import http from 'node:http'
import https from 'node:https'
import { args, report } from './lib.mjs'

// The home page's own hero line. The badge words also sit in every page's
// meta description, so they cannot tell the home page from any other.
const HOME_MARK = 'Every contractor. Every supplier.'
const NOT_SET_UP = 'This site is not set up yet.'

const a = args()
const base = new URL(a.base)
const local = base.hostname === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(base.hostname)
const platform = a.platform ?? (local ? 'etyme.com' : base.hostname.replace(/^www\./, ''))
const second = a.second ?? process.env.VERIFY_SECOND_TENANT ?? ''
const r = report('tenant-hosts')

/** GET / on a host: the live host itself, or the local server with that Host header. */
function get(host) {
  const target = local ? base : new URL(`https://${host}/`)
  const lib = target.protocol === 'http:' ? http : https
  return new Promise((resolve) => {
    const q = lib.request({ hostname: target.hostname, port: target.port || undefined, path: '/', method: 'GET', headers: { host } }, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (c) => { body += c })
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body }))
    })
    q.on('error', (e) => resolve({ status: 0, body: String(e) }))
    q.setTimeout(30000, () => { q.destroy(new Error('timed out')) })
    q.end()
  })
}
const title = (body) => (body.match(/<title>([^<]*)/)?.[1] ?? '').trim()
const isHome = (body) => body.includes(HOME_MARK)

for (let round = 1; round <= 2; round++) {
  const tapin = await get(`tapin.${platform}`)
  r.ok(`round ${round}: tapin's address opens Tapin's door`, tapin.status === 200 && /Tapin/.test(title(tapin.body)), `${tapin.status} "${title(tapin.body)}"`)
  r.ok(`round ${round}: tapin's address is not the home page`, !isHome(tapin.body))

  if (second) {
    const s = await get(`${second}.${platform}`)
    r.ok(`round ${round}: the second live tenant's address opens its own door`, s.status === 200 && !isHome(s.body) && !/Tapin/.test(title(s.body)), `${s.status}`)
  } else {
    r.skip(`round ${round}: the second live tenant's address opens its own door`, 'pass --second=<slug> or VERIFY_SECOND_TENANT')
  }

  const nobody = await get(`verify-nobody-${round}.${platform}`)
  r.ok(`round ${round}: an address nobody holds says it is not set up, with a 404`, nobody.status === 404 && nobody.body.includes(NOT_SET_UP), `${nobody.status}`)
  r.ok(`round ${round}: an address nobody holds is not the home page`, !isHome(nobody.body))

  const www = await get(`www.${platform}`)
  r.ok(`round ${round}: www keeps Etyme's home page`, www.status === 200 && isHome(www.body), `${www.status}`)
}
r.done()
