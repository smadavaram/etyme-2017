// One reader for "is this database on this machine": the walk runner and the world script both ask it.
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

