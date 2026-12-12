import { describe, it, expect } from 'vitest'
import { readWorkerAsk, respondWorker, WORKER_CLARIFY } from '@/app/api/conversations/twin/worker'

describe('a worker’s pay and on-hold questions reach her own readers, and an unclear ask gets one short question (decision 213)', () => {
  it('"When am I paid for last week?" is read as a pay question', () => {
    expect(readWorkerAsk('When am I paid for last week?')).toBe('OWED')
  })
  it('"What is on hold?" is read as a question about where her weeks stand', () => {
    expect(readWorkerAsk('What is on hold?')).toBe('SIGNED')
  })
  it('an unclear ask ("hmm the other thing") gets one short question, never a refusal that lists topics', async () => {
    const a = await respondWorker('hmm the other thing', { facts: async () => { throw new Error('not read') } })
    expect(a.says).toBe(WORKER_CLARIFY)
    expect(WORKER_CLARIFY).toBe('What would you like to know: your weeks, your pay or your papers?')
    expect(a.says).not.toMatch(/cannot answer/)
  })
})
