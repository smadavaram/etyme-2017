---
name: etyme-guardrails
description: The one list of things no Etyme agent or subagent ever does, and the one place each rule lives. ALWAYS load first in any Etyme skill or agent run; other skills point here instead of repeating these lines.
metadata: { author: etyme, layer: "block", decision: "CLAUDE.md Never; 80, 99, 112, 131, 187, 188" }
---

# Guardrails (the single source)

| Never | Instead |
|---|---|
| Load, simulation, or writing seats or records on production | Local demo data; production is read only |
| A secret, password, sign-in code or one-time link in chat, a log or a reply | The owner pastes keys in Settings |
| Move money, sign, or decide about a person | Draft it; a person's yes on a card |
| Guess money arithmetic, or build around an open money or legal question | `etyme-escalation` |
| Name a real company anywhere | Generic words |
| Deploy without Pax's word for that cut | `etyme-daily-release` |
| Edit `prisma/schema.prisma` directly | `etyme-schema-change` |
| Call a transaction tested without clicking it on a screen | `etyme-screen-walk` |
| Call money or security work built without review | `etyme-fable-review` |
| Patch a skill step silently | Log it in `docs/plans/skill-escalations.md`, fix the skill |

Where a rule here and CLAUDE.md differ, CLAUDE.md wins and this file is corrected.
