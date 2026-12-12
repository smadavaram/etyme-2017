/**
 * Decision 213, Ask Etyme voice (owner, 2026-12-11: "be short crisp and
 * direct yet kind. Less text, less ai slop."). The style is set once, in
 * the agent's system copy, never per answer; and the page carries no
 * explainer prose and no stray boundary fragment.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MODEL_SYSTEM, REPLY_STYLE, boundarySays } from '@/app/api/conversations/twin/ask'

const src = (p: string) => readFileSync(join(process.cwd(), 'src', p), 'utf8')

describe('Ask Etyme answers short, direct and kind', () => {
  it('the agent system copy says: the answer or the data first, no preamble, no how-it-works, no filler, lists as lists, short, direct, kind', () => {
    expect(REPLY_STYLE).toMatch(/answer or the data first/i)
    expect(REPLY_STYLE).toMatch(/no preamble/i)
    expect(REPLY_STYLE).toMatch(/never explain how Etyme works/i)
    expect(REPLY_STYLE).toMatch(/no filler/i)
    expect(REPLY_STYLE).toMatch(/list, one item per line/i)
    expect(REPLY_STYLE).toMatch(/short, direct and kind/i)
    expect(MODEL_SYSTEM).toContain(REPLY_STYLE)
  })

  it('the Ask Etyme header keeps its explainer behind a "?" and prints no blurb line', () => {
    const chat = src('app/dashboard/conversations/ask-etyme.tsx')
    const header = chat.slice(chat.indexOf('<header'), chat.indexOf('</header>'))
    expect(header).toContain('<HelpTip')
    expect(header).not.toContain('{SUBTITLE}</p>')
  })

  it('the first screen never ends on the fragment "this deployment."', () => {
    for (const s of ['ON', 'OFF', 'NO_KEY'] as const) expect(boundarySays(s)).not.toMatch(/deployment/)
  })

  it('the "?" is a button a keyboard reaches, and its text opens in a popover', () => {
    const tip = src('components/help-tip.tsx')
    expect(tip).toContain('<button')
    expect(tip).toContain('aria-expanded')
    expect(tip).toContain("'Escape'")
  })
})
