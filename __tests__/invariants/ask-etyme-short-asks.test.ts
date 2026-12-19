import { describe, it, expect } from 'vitest'
import { shortAsk, CLARIFY_FIX, CLARIFY_TOPIC, HOW_TO_SAYS } from '@/app/api/conversations/twin/transaction'

describe('Ask Etyme meets a greeting, an unclear ask and a how-to ask in one short line (decision 213)', () => {
  it('a greeting is answered with what needs the person, not the scope sentence', () => {
    expect(shortAsk('hello')).toEqual({ kind: 'GREETING' })
    expect(shortAsk('Good morning!')).toEqual({ kind: 'GREETING' })
  })
  it('an unclear ask gets one short clarifying question', () => {
    expect(shortAsk('fix it')).toEqual({ kind: 'CLARIFY', says: CLARIFY_FIX })
    expect(CLARIFY_FIX).toBe('Fix what: a timesheet, a bill or a contract?')
  })
  it('a garbled or vague ask ("asdf what about the thing") gets one short question naming four topics, never the scope sentence', () => {
    expect(shortAsk('asdf what about the thing')).toEqual({ kind: 'CLARIFY', says: CLARIFY_TOPIC })
    expect(shortAsk('what about the thing')).toEqual({ kind: 'CLARIFY', says: CLARIFY_TOPIC })
    expect(shortAsk('qwrt')).toEqual({ kind: 'CLARIFY', says: CLARIFY_TOPIC })
    expect(CLARIFY_TOPIC).toBe('What would you like to know: people, hours, bills or papers?')
  })
  it('a how-to ask links the guide instead of explaining how Etyme works', () => {
    expect(shortAsk('How does payroll work here?')).toEqual({ kind: 'HOW_TO', says: HOW_TO_SAYS, href: '/docs' })
    expect(HOW_TO_SAYS.split(/\s+/).length).toBeLessThan(12)
  })
  it('a plain record question is left to the rules', () => {
    expect(shortAsk('Which timesheets are waiting?')).toBeNull()
    expect(shortAsk('What are we owed?')).toBeNull()
  })
})

import { readAsk } from '@/app/api/conversations/twin/ask'
describe('the short-ask reading never takes a question the rules already read', () => {
  it('"hello", "fix it" and "How does payroll work here?" reach the rules as free text, so the short reading applies', () => {
    for (const q of ['hello', 'fix it', 'How does payroll work here?']) expect(readAsk(q).kind, q).toBe('ASK')
  })
})
