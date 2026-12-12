import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import path from 'path'
import { clientEmailDoor } from '@/app/api/submissions/row-doors'
import { EMAIL_TO_CLIENT, whyNotSendYet } from '@/app/dashboard/submissions/client-email-words'
import { BAD_ADDRESS_SAYS } from '@/lib/candidate-to-client'

/**
 * Duet package 2, the button (Pax, 2026-12-12: "sending to the client is
 * the whole point of the package, so the action belongs on the screen").
 * "Email to client" is drawn on a row only where the client-email route
 * would take the press: the firm that put her forward, a seat that puts
 * people forward, a client not on Etyme. Her yes and whether mail can
 * leave are said in the dialog, in the route's own words.
 */

const src = (f: string) => readFileSync(path.join(process.cwd(), f), 'utf8')
const own = { companyId: 'firm-a', permissions: ['submissions.create'] }
const row = { fromCompanyId: 'firm-a', toCompanyClaimed: false }

describe('whether a row offers Email to client', () => {
  it('is offered to the firm that put her forward, for a client not on Etyme', () => {
    expect(clientEmailDoor(own, row)).toEqual({ open: true, says: null })
    expect(clientEmailDoor({ companyId: 'firm-a', permissions: ['*'] }, row).open).toBe(true)
  })
  it('is not offered to another firm', () => {
    expect(clientEmailDoor({ ...own, companyId: 'firm-b' }, row).open).toBe(false)
    expect(clientEmailDoor({ ...own, companyId: null }, row).open).toBe(false)
  })
  it('is not offered to a seat that does not put people forward', () => {
    expect(clientEmailDoor({ ...own, permissions: ['submissions.read'] }, row).open).toBe(false)
  })
  it('is not offered when the client is on Etyme: it goes through Etyme instead', () => {
    expect(clientEmailDoor(own, { ...row, toCompanyClaimed: true }).open).toBe(false)
  })
})

describe('the dialog\'s one field, the client\'s email address', () => {
  it('is named on the button and the heading the same way', () => {
    expect(EMAIL_TO_CLIENT).toBe('Email to client')
  })
  it('says why Send waits, in a sentence, until the draft is in, mail can leave and the address is one address', () => {
    expect(whyNotSendYet({ drafted: false, mailCanLeave: true, says: null, email: 'a@b.example' })).toBe('Reading the draft…')
    expect(whyNotSendYet({ drafted: true, mailCanLeave: false, says: 'Email is not set up here, so this cannot be sent yet.', email: 'a@b.example' }))
      .toBe('Email is not set up here, so this cannot be sent yet.')
    expect(whyNotSendYet({ drafted: true, mailCanLeave: true, says: null, email: '' })).toBe(BAD_ADDRESS_SAYS)
    expect(whyNotSendYet({ drafted: true, mailCanLeave: true, says: null, email: 'a@b.example, c@d.example' })).toBe(BAD_ADDRESS_SAYS)
    expect(whyNotSendYet({ drafted: true, mailCanLeave: true, says: null, email: ' Hiring@Harbor.example ' })).toBeNull()
  })
})

describe('the screen', () => {
  const PAGE = src('src/app/dashboard/submissions/page.tsx')
  const DIALOG = src('src/app/dashboard/submissions/client-email-dialog.tsx')
  const LIST = src('src/app/api/submissions/route.ts')

  it('draws the button only where the list route opened it, on what the firm sent', () => {
    expect(PAGE).toContain("direction === 'sent' && row.clientEmail?.open === true")
    expect(LIST).toContain('clientEmail: clientEmailDoor(')
  })
  it('never hands the client company\'s sign-up date to the screen', () => {
    expect(LIST).toContain('toCompany: { id: s.toCompany.id, name: s.toCompany.name },')
  })
  it('drafts first, then sends on the one press, through the one route', () => {
    expect(DIALOG).toContain("JSON.stringify({ action: 'draft' })")
    expect(DIALOG).toContain("JSON.stringify({ action: 'send', email })")
    expect(DIALOG).toContain('/client-email`')
  })
})
