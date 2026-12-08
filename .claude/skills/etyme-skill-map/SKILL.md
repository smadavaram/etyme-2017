---
name: etyme-skill-map
description: Index of the Etyme skills, which layer each is in, what calls what, and which agent uses which. ALWAYS read before writing or changing an Etyme skill, so a rule is added once and called, never copied.
metadata: { author: etyme, layer: "index" }
---

# Skill map

**Rule: a rule lives in exactly one skill. Others call it by name.**
`__tests__/invariants/skills-no-duplication.test.ts` fails when a block's
rule text is copied into another skill.

## Two layers

| Layer | Skill | Holds | Calls |
|---|---|---|---|
| Block | `etyme-guardrails` | The never list | — |
| Block | `etyme-escalation` | Who decides what; the one card; park and record | guardrails |
| Block | `etyme-schema-change` | One schema change at a time | guardrails, escalation, fable-review |
| Block | `etyme-screen-walk` | Click, save, prove three ways, run twice | guardrails, escalation |
| Block | `etyme-fable-review` | Lenses, two skeptics, confirmed only | guardrails |
| Flow | `etyme-work-package` | Build one package end to end | scout → schema-change? → screen-walk → fable-review? → escalation |
| Flow | `etyme-daily-cut` | Gather green packages, one release check | screen-walk (saved walks) |
| Flow | `etyme-daily-release` | Replay, smoke, verify | guardrails |
| Flow | `etyme-retest-intake` | Failed retest → tomorrow's first package | screen-walk, work-package |

## Who uses which

| Agent | Starts with | Calls |
|---|---|---|
| Domain builders (money, regulatory, demand, supply, conversation, market) | work-package | the blocks it names |
| etyme-architect | schema-change | escalation |
| etyme-release | daily-cut, daily-release | screen-walk |
| Walkers and reviewers (subagents) | screen-walk or fable-review | escalation |
| etyme-flow, etyme-scout | guardrails | escalation |

A subagent is given the skill names in its brief, never the rule text.
