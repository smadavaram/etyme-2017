import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { queueOnCard } from '@/app/dashboard/conversations/ask-etyme'

/**
 * UI defect R5, "Ask Etyme queue drawn twice" (2026-12-13). The card above
 * the chat carries the queue, one at a time. The greeting's reply drew the
 * same queue again as cards with Open and Not now under it, so a phone
 * showed "Chase invoice" on top and the rest of the line again below.
 * While the card shows, the reply says where the queue is and draws none.
 */
const s = readFileSync('src/app/dashboard/conversations/ask-etyme.tsx', 'utf8')

describe('the queue is drawn once in Ask Etyme', () => {
  it('a reply reads whether the card above is showing', () => {
    expect(s).toMatch(/function Reply\([\s\S]*?const stripShown = useContext\(StripShown\)/)
  })
  it('the queue cards in a reply are drawn only when the card above is not', () => {
    expect(s).toContain("(answer.queue ?? []).length > 0 && !stripShown && (")
    expect(s).toContain("(answer.queue ?? []).length > 0 && stripShown && (")
  })
  it('in their place the reply says where they are, in a plain sentence', () => {
    expect(queueOnCard(1)).toBe('It is on the card above.')
    expect(queueOnCard(5)).toBe('They are on the card above, one at a time.')
  })
  it('the top card itself still mounts above the chat and tells the chat when it shows', () => {
    expect(s).toContain('<OneCard onShown={setOneCard}')
    expect(s).toContain('<StripShown.Provider value={oneCard}>')
  })
})
