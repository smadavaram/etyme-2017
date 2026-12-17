import { describe, it, expect } from 'vitest'
import { mayEnter, mayApprove, approvingOwnHours, acceptingOwnSubmission, sameFirmBothSides, NO_SELF_ACCEPTANCE } from '@/lib/timesheet-authority'

/**
 * An approved timesheet is the goods receipt. The invoice, the three-way
 * match, the payment and the margin all rest on it — and approving it
 * required nothing but being signed in, so any account on the platform
 * could approve any timesheet at any company.
 *
 * Three parties, wanting three different things: the person enters their
 * hours, and nobody else does — their agency's allowance to enter on their
 * behalf was withdrawn by the founder on 2026-09-28 — and the buyer
 * approves.
 */

const CONTRACT = {
  personId: 'anita',
  vendorCompanyId: 'tecwyn',
  clientCompanyId: 'talvern',
  endClientCompanyId: null,
}

const THREE_PARTY = { ...CONTRACT, clientCompanyId: 'globalstaff-msp', endClientCompanyId: 'talvern' }

function actor(over: Partial<Parameters<typeof mayEnter>[0]> = {}) {
  return {
    personId: 'somebody',
    companyId: 'talvern',
    permissions: ['timesheets.approve'] as readonly string[],
    ...over,
  }
}

describe('entering hours', () => {
  it('lets the person who worked them enter them', () => {
    expect(mayEnter(actor({ personId: 'anita', companyId: null, permissions: [] }), CONTRACT).ok).toBe(true)
  })

  it('refuses their agency, which is paid on the week and so does not file it for them', () => {
    // Was allowed until 2026-09-28. The founder: "worker files their own
    // week only". A week typed in by the firm paid on it is the firm
    // vouching for its own invoice.
    const v = mayEnter(
      actor({ companyId: 'tecwyn', permissions: ['*'] }),
      { ...CONTRACT, personName: 'Anita Rao' }
    )
    expect(v.ok).toBe(false)
    expect(v.reason).toBe('Only Anita Rao can file their week. Ask them to file it from their own page.')
  })

  it('refuses a stranger signed in at another company', () => {
    // What this used to allow: anybody at all submitting anybody's week.
    expect(mayEnter(actor({ companyId: 'rival', permissions: ['timesheets.read'] }), CONTRACT).ok).toBe(false)
  })

  it('refuses the client, who receives the work rather than reports it', () => {
    expect(mayEnter(actor({ companyId: 'talvern' }), CONTRACT).ok).toBe(false)
  })

  it('says who may, rather than just refusing', () => {
    const v = mayEnter(actor({ companyId: 'rival' }), CONTRACT)
    expect(v.reason).toBe('Only the person who worked these hours can file them. Ask them to file the week from their own page.')
  })
})

describe('approving hours', () => {
  it('lets the client approve work done for them', () => {
    expect(mayApprove(actor({ companyId: 'talvern' }), CONTRACT).ok).toBe(true)
  })

  it('lets the end client approve where somebody else is billed', () => {
    // The layer cake: an MSP is invoiced, the work happens at the
    // enterprise, and it is the enterprise that knows whether it happened.
    expect(mayApprove(actor({ companyId: 'talvern' }), THREE_PARTY).ok).toBe(true)
  })

  it('needs the permission, not merely the right company', () => {
    expect(mayApprove(actor({ companyId: 'talvern', permissions: [] }), CONTRACT).ok).toBe(false)
  })

  it('refuses a company with nothing to do with the contract', () => {
    const v = mayApprove(actor({ companyId: 'rival' }), CONTRACT)
    expect(v.ok).toBe(false)
    expect(v.reason).toMatch(/only the company being billed/i)
  })

  it('lets the agency approve, and says so, where the buyer is not on Etyme', () => {
    // Refusing would stop billing altogether for every vendor whose client
    // has not joined. Allowed, and recorded as what it is.
    const v = mayApprove(actor({ companyId: 'tecwyn' }), CONTRACT)
    expect(v.ok).toBe(true)
    expect(v.reason).toMatch(/because the buyer is not on Etyme/i)
  })

  it('never lets anybody approve their own hours', () => {
    // Whatever else they hold. A consultant with a role at the client
    // would otherwise sign off their own week.
    expect(approvingOwnHours(actor({ personId: 'anita', companyId: 'talvern' }), CONTRACT)).toBe(true)
  })

  it('treats a wildcard permission as holding the permission', () => {
    expect(mayApprove(actor({ companyId: 'talvern', permissions: ['*'] }), CONTRACT).ok).toBe(true)
  })
})

describe('a seat on a public address is told its address is why it may not sign hours', () => {
  it('a seat invited on a public address is told its address, not its role, is why it may not sign hours off', () => {
    const v = mayApprove({ ...actor({ companyId: 'talvern', permissions: [] }), companyName: 'Tapin', publicSeat: true }, CONTRACT)
    expect(v.ok).toBe(false)
    expect(v.reason).toMatch(/^You were invited to Tapin on a public address/)
  })

  it('a seat on its company’s own address that cannot sign hours is still told who at the firm does', () => {
    const v = mayApprove({ ...actor({ companyId: 'talvern', permissions: [] }), companyName: 'Tapin', publicSeat: false }, CONTRACT)
    expect(v.ok).toBe(false)
    expect(v.reason).not.toMatch(/public address/)
  })

  it('every route that asks who may sign hours passes whether the seat is on a public address', () => {
    for (const f of ['src/app/api/timesheets/route.ts', 'src/app/api/timesheets/[id]/approve/route.ts', 'src/app/api/timesheets/[id]/reject/route.ts']) {
      expect(require('node:fs').readFileSync(f, 'utf8')).toContain('publicSeat: caller.publicSeat ?? false,')
    }
  })
})

describe('the approver named on the contract (ruled 2026-12-17)', () => {
  const NAMED = { ...CONTRACT, namedApproverPersonId: 'priya', namedApproverName: 'Priya Shah' }

  it('lets the named approver approve', () => {
    expect(mayApprove(actor({ personId: 'priya' }), NAMED).ok).toBe(true)
  })

  it('refuses anyone else at the client, however senior, and says who may', () => {
    const v = mayApprove(actor({ personId: 'cfo', permissions: ['*'] }), NAMED)
    expect(v.ok).toBe(false)
    expect(v.notTheNamedApprover).toBe(true)
    expect(v.reason).toBe('Only Priya Shah can approve this week, because the contract names them as its approver.')
  })

  it('leaves the client side as before where the contract names nobody', () => {
    expect(mayApprove(actor(), { ...CONTRACT, namedApproverPersonId: null }).ok).toBe(true)
  })

  it('does not change the agency closing its own week when the buyer is not on Etyme', () => {
    expect(mayApprove(actor({ companyId: 'tecwyn' }), NAMED).ok).toBe(true)
  })
})

describe('the named approver binds only the firm receiving the work', () => {
  const CHAIN = { ...THREE_PARTY, namedApproverPersonId: 'priya', namedApproverName: 'Priya Shah' }

  it('refuses another seat at the end client', () => {
    expect(mayApprove(actor({ personId: 'cfo', companyId: 'talvern' }), CHAIN).ok).toBe(false)
  })

  it('leaves the firm in the middle signing its own turn', () => {
    expect(mayApprove(actor({ personId: 'msp-desk', companyId: 'globalstaff-msp' }), CHAIN).ok).toBe(true)
  })
})

describe('no self-acceptance (ruled 2026-12-17): the check is on the person, never the hat', () => {
  it('refuses the submitter accepting from any company seat', () => {
    for (const companyId of ['talvern', 'tecwyn', 'globalstaff-msp', 'somewhere-else']) {
      expect(approvingOwnHours(actor({ personId: 'anita', companyId, permissions: ['*'] }), CONTRACT)).toBe(true)
    }
  })

  it('compares people, so a missing person never counts as a match', () => {
    expect(acceptingOwnSubmission('anita', 'anita')).toBe(true)
    expect(acceptingOwnSubmission('priya', 'anita')).toBe(false)
    expect(acceptingOwnSubmission(null, null)).toBe(false)
    expect(acceptingOwnSubmission(undefined, 'anita')).toBe(false)
  })

  it('says why in one sentence, without naming a hat', () => {
    expect(NO_SELF_ACCEPTANCE).toBe('Nobody accepts work they submitted themselves, whichever company they are signed in as. Someone else has to accept it.')
  })

  it('knows a hop with one firm on both sides', () => {
    expect(sameFirmBothSides('tecwyn', 'tecwyn')).toBe(true)
    expect(sameFirmBothSides('tecwyn', 'talvern')).toBe(false)
    expect(sameFirmBothSides(null, null)).toBe(false)
  })
})
