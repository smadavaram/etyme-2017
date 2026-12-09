import { describe, it, expect } from 'vitest'
// @ts-expect-error a plain .mjs module with no type declarations
import { localOnly } from '../../scripts/walk-world/local-only.mjs'

/**
 * The walk runner (scripts/verify/local-walk-setup.mjs) seeds, sets seat
 * passwords and presses Save. It runs only against a database on this
 * machine, and it reads every host the URL names, query parameters too.
 */
describe('the local walk setup runs only against a database on this machine', () => {
  it('accepts localhost, 127.0.0.1 and ::1', () => {
    expect(localOnly('postgresql://u:p@localhost:5432/etyme_walks').ok).toBe(true)
    expect(localOnly('postgresql://u:p@127.0.0.1/etyme_walks').ok).toBe(true)
    expect(localOnly('postgresql://u:p@[::1]:5432/etyme_walks').ok).toBe(true)
  })

  it('refuses a remote host', () => {
    expect(localOnly('postgresql://u:p@db.example.com:5432/etyme').ok).toBe(false)
  })

  it('refuses a local address whose host= query parameter points elsewhere', () => {
    expect(localOnly('postgresql://u:p@localhost/etyme?host=db.example.com').ok).toBe(false)
    expect(localOnly('postgresql://u:p@localhost/etyme?sslmode=disable&hostaddr=10.0.0.5').ok).toBe(false)
  })

  it('refuses a host hidden after a user name that reads like localhost', () => {
    expect(localOnly('postgresql://localhost@db.example.com/etyme').ok).toBe(false)
  })

  it('refuses a missing or unreadable address, and anything that is not Postgres', () => {
    expect(localOnly(undefined).ok).toBe(false)
    expect(localOnly('not a url').ok).toBe(false)
    expect(localOnly('mysql://u:p@localhost/etyme').ok).toBe(false)
  })
})
