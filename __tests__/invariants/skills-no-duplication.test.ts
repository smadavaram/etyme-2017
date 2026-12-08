import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Modular skills (Sharath, 2026-12-08): a rule lives in one Etyme skill and is
 * called by name everywhere else, so agents and subagents never load two copies
 * that can drift apart. The index is `etyme-skill-map`.
 */
const dir = join(__dirname, '../../.claude/skills')
const skills = readdirSync(dir).filter((d) => d.startsWith('etyme-') && existsSync(join(dir, d, 'SKILL.md')))
const text = (s: string) => readFileSync(join(dir, s, 'SKILL.md'), 'utf8')

/** Phrases that belong to exactly one block skill. */
const OWNED: Record<string, RegExp[]> = {
  'etyme-escalation': [/\| Question \| Goes to \| Never \|/, /Never build around an open money or legal question/],
  'etyme-guardrails': [/Load, simulation, or writing seats or records on production/, /A secret, password, sign-in code or one-time link/],
  'etyme-screen-walk': [/Prove each Save three ways/],
  'etyme-fable-review': [/Two skeptics per finding/],
  'etyme-schema-change': [/1 ask → 2 queue → 3 design/],
}

describe('Etyme skills are modular: each rule lives once and is called by name', () => {
  it('every Etyme skill names its layer: block, flow or index', () => {
    const missing = skills.filter((s) => !/layer: "(block|flow|index)"/.test(text(s)))
    expect(missing).toEqual([])
  })

  it('a block’s own rule text appears in no other skill', () => {
    const copies: string[] = []
    for (const [owner, phrases] of Object.entries(OWNED)) {
      for (const other of skills.filter((s) => s !== owner)) {
        for (const p of phrases) if (p.test(text(other))) copies.push(`${other} copies ${owner}: ${p}`)
      }
    }
    expect(copies).toEqual([])
  })

  it('every skill the map lists exists, and every Etyme skill is on the map', () => {
    const map = text('etyme-skill-map')
    const named = [...new Set(map.match(/etyme-[a-z-]+/g) ?? [])].filter((n) => !n.startsWith('etyme-architect') && !['etyme-release', 'etyme-flow', 'etyme-scout'].includes(n))
    expect(named.filter((n) => !skills.includes(n))).toEqual([])
    expect(skills.filter((s) => s !== 'etyme-skill-map' && !map.includes(s))).toEqual([])
  })

  it('every flow and block skill calls the guardrails instead of restating them', () => {
    const silent = skills.filter((s) => !['etyme-guardrails', 'etyme-skill-map'].includes(s) && /layer: "(block|flow)"/.test(text(s)) && !/etyme-guardrails/.test(text(s)))
    expect(silent).toEqual([])
  })
})
