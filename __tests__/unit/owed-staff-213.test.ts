import { describe, it, expect, vi } from 'vitest'
vi.mock('@/components/session-provider', () => ({ useSession: () => ({}) }))
import { mayAskOwed } from '@/components/shell/ask-etyme-mark'

describe('the Ask Etyme number for Etyme staff (decision 213)', () => {
  it('a staff caller with no seat and no work of her own never asks the decision queue', () => {
    expect(mayAskOwed({ loading: false, contextType: null, isWorker: false })).toBe(false)
  })
  it('a seat, or a worker with her own work, still asks it', () => {
    expect(mayAskOwed({ loading: false, contextType: 'EMPLOYEE', isWorker: false })).toBe(true)
    expect(mayAskOwed({ loading: false, contextType: null, isWorker: true })).toBe(true)
  })
  it('nothing is asked while the session is still loading', () => {
    expect(mayAskOwed({ loading: true, contextType: 'EMPLOYEE', isWorker: false })).toBe(false)
  })
})
