import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const ASK = readFileSync('src/app/dashboard/conversations/ask-etyme.tsx', 'utf8')
const CARD = readFileSync('src/app/dashboard/conversations/one-card.tsx', 'utf8')

// Decision 213, round-4 audit item 6: one filled action per viewport.
describe('Ask Etyme draws the queue’s filled button once, in the strip', () => {
  it('a queue card in the thread is drawn plain while the strip above shows the next decision', () => {
    expect(ASK).toContain('StripShown.Provider value={oneCard}')
    const view = ASK.slice(ASK.indexOf('function QueueCardView'), ASK.indexOf('function QueueCardView') + 4000)
    expect(view).toContain('useContext(StripShown)')
    expect(view).not.toMatch(/className="btn-primary text-\[13px\]"/)
    const worker = ASK.slice(ASK.indexOf('function WorkerCardView'), ASK.indexOf('function WorkerCardView') + 4000)
    expect(worker).toContain('useContext(StripShown)')
    expect(worker).not.toMatch(/className="btn-primary text-\[13px\]"/)
  })
  it('on a phone the strip wraps to two lines, so the name and the figure show, never cut to “…”', () => {
    const strip = CARD.slice(CARD.indexOf('data-one-card-compact'), CARD.indexOf('data-one-card-compact') + 900)
    expect(strip).not.toContain('truncate')
    expect(strip).toContain('line-clamp-2')
    expect(strip).toContain('basis-full')
  })
})
