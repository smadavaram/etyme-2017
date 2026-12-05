import { describe, it, expect } from 'vitest'
import { mayAssignTo, lessonsAssigned, assignmentDone } from '@/lib/training/assignment'

/** Record 137 correction: training is assigned only to people on the firm's own record, and done when its lessons are. */
describe('who training can be assigned to', () => {
  it('a seat at the firm can be assigned', () => {
    expect(mayAssignTo({ name: 'Sela', holdsSeat: true, grantedListing: false }, 'Brightmoor').ok).toBe(true)
  })
  it('a consultant who granted the firm her listing can be assigned', () => {
    expect(mayAssignTo({ name: 'Lior', holdsSeat: false, grantedListing: true }, 'Brightmoor').ok).toBe(true)
  })
  it('a consultant not on the firm’s record cannot be assigned, and the refusal says why in a sentence', () => {
    const r = mayAssignTo(null, 'Brightmoor')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.message).toMatch(/not on Brightmoor's record/)
    expect(mayAssignTo({ name: 'Asha', holdsSeat: false, grantedListing: false }, 'Brightmoor').ok).toBe(false)
  })
})

describe('when an assignment is finished', () => {
  const track = ['a', 'b', 'c']
  it('a whole-track assignment names every lesson of the track', () => {
    expect(lessonsAssigned(track, null)).toEqual(track)
  })
  it('a one-lesson assignment names that lesson, and a lesson not in the track names nothing', () => {
    expect(lessonsAssigned(track, 'b')).toEqual(['b'])
    expect(lessonsAssigned(track, 'z')).toEqual([])
  })
  it('finishing the assigned lessons marks the assignment complete, and not before', () => {
    expect(assignmentDone(track, ['a', 'b'])).toBe(false)
    expect(assignmentDone(track, ['c', 'a', 'b'])).toBe(true)
    expect(assignmentDone(['b'], ['b'])).toBe(true)
  })
  it('an assignment naming nothing is never complete', () => {
    expect(assignmentDone([], ['a'])).toBe(false)
  })
})
