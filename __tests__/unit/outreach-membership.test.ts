/**
 * D-009: a company that loses its place after the batch's yes is left out
 * of that batch, and a person may remove, pause, resume or cancel. Pure.
 * Made-up firms only.
 */
import { describe, it, expect } from 'vitest'
import fs from 'fs'
import {
  membershipRefusal, excludedWords, mayChangeBatch, batchActRefusal, batchActDone, pausedByPerson,
  OUTREACH_BATCH_PAUSED, OUTREACH_BATCH_RESUMED,
} from '@/lib/outreach/membership'
import { letterWords } from '@/lib/outreach/batch-rules'

const judge = (side: string, positions: string[], firmClass: string | null = null) =>
  membershipRefusal({ side, positions, firmClass, companyName: 'Fenwick Fasteners' })

describe('who still belongs in a supplier batch', () => {
  it('a company still holding the Supplier position stays in a supplier batch', () => {
    expect(judge('SUPPLIER', ['SUPPLIER'])).toBeNull()
  })
  it('a declassified company is left out of a supplier batch, in a sentence naming it', () => {
    const out = judge('SUPPLIER', [])
    expect(out?.reason).toBe('NO_LONGER_SUPPLIER')
    expect(out?.says).toMatch(/^Fenwick Fasteners is no longer one of your suppliers/)
  })
  it('a prime above the firm is not a supplier, so it is left out of a supplier batch', () => {
    expect(judge('SUPPLIER', ['PRIME'])?.reason).toBe('NO_LONGER_SUPPLIER')
  })
  it('a company marked End client only is left out of a supplier batch even while it still holds Supplier', () => {
    const out = judge('SUPPLIER', ['SUPPLIER'], 'END_CLIENT_ONLY')
    expect(out?.reason).toBe('END_CLIENT_ONLY')
    expect(out?.says).toMatch(/marked End client only on your record, so it cannot be your supplier/)
  })
})

describe('who still belongs in a customer batch', () => {
  it('a customer, a prime above the firm and an MSP each stay in a customer batch', () => {
    for (const p of ['CUSTOMER', 'PRIME', 'MSP']) expect(judge('CUSTOMER', [p])).toBeNull()
  })
  it('a declassified company is left out of a customer batch', () => {
    expect(judge('CUSTOMER', [])?.reason).toBe('NO_LONGER_CUSTOMER')
  })
  it('a company now only a supplier is left out of a customer batch', () => {
    expect(judge('CUSTOMER', ['SUPPLIER'])?.reason).toBe('NO_LONGER_CUSTOMER')
  })
})

describe('letters that are not about a company’s position', () => {
  it('a candidate’s update letter and a letter to one contact are never judged by company position', () => {
    expect(judge('CANDIDATE', [], 'END_CLIENT_ONLY')).toBeNull()
    expect(judge('DIRECT', [], 'END_CLIENT_ONLY')).toBeNull()
    expect(judge(undefined as unknown as string, [])).toBeNull()
  })
})

describe('what the batch page says about a letter left out', () => {
  it('each exclusion reads as excluded with its reason, and any other stop keeps its old sentence', () => {
    for (const r of ['NO_LONGER_SUPPLIER', 'NO_LONGER_CUSTOMER', 'END_CLIENT_ONLY', 'REMOVED', 'CANCELLED']) expect(excludedWords(r)).toMatch(/^Excluded\./)
    expect(excludedWords('BOUNCED')).toBeNull()
    const l = { state: 'STOPPED', attempt: 0, nextDueAt: null, interestedAt: null, optedOut: false, bounced: false }
    expect(letterWords({ ...l, stoppedReason: 'NO_LONGER_SUPPLIER' })).toMatch(/no longer one of your suppliers/)
    expect(letterWords({ ...l, stoppedReason: 'NOT_SENT' })).toBe('Not sent. The contact could not be written to when its turn came.')
  })
})

describe('who may change a released batch', () => {
  it('the Owner may, and the person the batch card was put to may', () => {
    expect(mayChangeBatch({ isOwner: true, personId: 'p1', cardOwnerId: 'p2' }).ok).toBe(true)
    expect(mayChangeBatch({ isOwner: false, personId: 'p2', cardOwnerId: 'p2' }).ok).toBe(true)
  })
  it('anybody else is refused in a sentence that names who may', () => {
    const out = mayChangeBatch({ isOwner: false, personId: 'p3', cardOwnerId: 'p2' })
    expect(out.ok).toBe(false)
    expect(!out.ok && out.says).toMatch(/Only the Owner, or the person this batch was put to/)
  })
})

describe('what can be done to a batch in each state', () => {
  it('a batch nobody has said yes to is refused with "Say Not now on its card."', () => {
    expect(batchActRefusal({ act: 'CANCEL', taskState: 'PROPOSED', paused: false })).toMatch(/Say Not now on its card\.$/)
  })
  it('a closed batch refuses every act, and the next one is a new batch that asks again', () => {
    for (const s of ['DONE', 'STOPPED', 'REFUSED']) expect(batchActRefusal({ act: 'PAUSE', taskState: s, paused: false })).toMatch(/new batch and asks again/)
  })
  it('pausing a paused batch and resuming a running one are refused in a sentence', () => {
    expect(batchActRefusal({ act: 'PAUSE', taskState: 'RUNNING', paused: true })).toBe('This batch is already paused.')
    expect(batchActRefusal({ act: 'RESUME', taskState: 'RUNNING', paused: false })).toBe('This batch is not paused.')
  })
  it('a letter with nothing more to send cannot be removed', () => {
    expect(batchActRefusal({ act: 'REMOVE', taskState: 'RUNNING', paused: false, letter: { state: 'STOPPED', attempt: 1, open: false } })).toMatch(/nothing to remove/)
    expect(batchActRefusal({ act: 'REMOVE', taskState: 'APPROVED', paused: false, letter: { state: 'READY', attempt: 0, open: true } })).toBeNull()
  })
  it('the last pause or resume row wins', () => {
    expect(pausedByPerson(OUTREACH_BATCH_PAUSED)).toBe(true)
    expect(pausedByPerson(OUTREACH_BATCH_RESUMED)).toBe(false)
    expect(pausedByPerson(null)).toBe(false)
  })
  it('the message after each act says what happened in the words of its control, and resume promises no letter goes twice', () => {
    expect(batchActDone('PAUSE')).toMatch(/^Paused\./)
    expect(batchActDone('RESUME')).toMatch(/nothing already sent goes again/)
    expect(batchActDone('CANCEL')).toMatch(/Letters already sent stand/)
    expect(batchActDone('REMOVE', 'Ada Moss')).toMatch(/^Removed Ada Moss from this batch/)
  })
})

describe('the batch page offers what its route asks', () => {
  const page = fs.readFileSync('src/app/dashboard/companies/outreach/[id]/page.tsx', 'utf8')
  const route = fs.readFileSync('src/app/api/outreach/batches/[id]/route.ts', 'utf8')
  const lib = fs.readFileSync('src/lib/outreach/batch.ts', 'utf8')
  it('every act the route takes has a control on the page, and remove sends the letter it names', () => {
    expect(route).toMatch(/export async function POST/)
    for (const a of ['REMOVE', 'PAUSE', 'RESUME', 'CANCEL']) expect(page).toContain(`act('${a}'`)
    expect(lib).toMatch(/b\.letterId/)
    expect(page).toMatch(/letterId/)
  })
  it('the controls are drawn only for a seat the route will take', () => {
    expect(route).toMatch(/mayChange/)
    expect(page).toMatch(/view\.mayChange/)
  })
  it('a letter left out reads "excluded" on the page', () => {
    expect(page).toMatch(/r\.excluded && <span[^>]*>excluded<\/span>/)
  })
  it('the help line says a company that loses its place is left out', () => {
    const create = fs.readFileSync('src/app/dashboard/companies/outreach/page.tsx', 'utf8')
    expect(create).toContain('A company that loses its place before its letter goes is left out.')
    expect(create).not.toContain('A company not classified is never in it.')
  })
  it('a refusal of who asked is logged before it is sent', () => {
    expect(route).toMatch(/if \(out\.refusedWho\) await logRefusal\([\s\S]*?\)\s*\n\s*return refused\(out\.status/)
  })
})
