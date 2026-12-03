import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { internalStaffSwitchShown, notInternalStaff } from '@/lib/consultant-portfolio/internal-staff-row'

const read = (p: string) => readFileSync(join(__dirname, '../..', p), 'utf8')

describe('the Owner’s internal staff switch on a Candidates row (D-004)', () => {
  it('the Owner sees the switch on somebody the firm employs, on the bench, or already internal staff', () => {
    for (const standing of ['EMPLOYED', 'ON_BENCH', 'INTERNAL_STAFF'] as const) {
      expect(internalStaffSwitchShown({ roleName: 'Owner', standing })).toBe(true)
    }
  })

  it('an admin, a recruiter or a seat with no role never sees the switch', () => {
    for (const roleName of ['Admin', 'Recruiter', null]) {
      expect(internalStaffSwitchShown({ roleName, standing: 'EMPLOYED' })).toBe(false)
    }
  })

  it('the Owner sees no switch on somebody asked, who said no, or on a project through a listing, because they hold no seat here', () => {
    for (const standing of ['ASKED', 'SAID_NO', 'ON_A_PROJECT', null] as const) {
      expect(internalStaffSwitchShown({ roleName: 'Owner', standing })).toBe(false)
    }
  })

  it('the Candidates page draws the switch only through the Owner-only rule', () => {
    const page = read('src/app/dashboard/consultants/page.tsx')
    expect(page).toContain('<InternalStaffSwitch')
    expect(page).toMatch(/internalStaffSwitchShown\(\{ roleName: session\.roleName/)
  })
})

describe('rolloff leaves internal staff off (D-004)', () => {
  it('somebody named as internal staff is left off the rolloff list, and everybody else stays', () => {
    const rows = [{ p: 'ana' }, { p: 'ravi' }, { p: 'mei' }]
    expect(notInternalStaff(rows, (r) => r.p, new Set(['ravi'])).map((r) => r.p)).toEqual(['ana', 'mei'])
  })

  it('with nobody named as internal staff, every row stays on the rolloff list', () => {
    expect(notInternalStaff([{ p: 'ana' }], (r) => r.p, new Set())).toHaveLength(1)
  })

  it('the rolloff route reads internal staff through the one reader, and its counts are the lists it returns', () => {
    const route = read('src/app/api/rolloff/route.ts')
    expect(route).toContain('internalStaffAt(')
    expect(route).toContain('total: trackedShown.length + untrackedShown.length')
    expect(route).not.toMatch(/rolloffs\.length/)
  })
})
