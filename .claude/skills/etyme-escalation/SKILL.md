---
name: etyme-escalation
description: Decide whether a question goes to Sharath, to Pax, to the tester, or is settled by the rules of record, and send it as one card with a recommendation. ALWAYS use when a work package hits a choice it cannot settle from CLAUDE.md and docs/decisions, or when a skill step cannot be done as written.
metadata: { author: etyme, layer: "block", decision: "94, 108, 123, 131, 187" }
---

# Escalation

Most questions are already answered. Look first; escalate only what is left.

```
1 search the record → 2 route → 3 one card → 4 park, keep working → 5 record the answer
```

## 1. Search the record first
CLAUDE.md, then `docs/decisions/` (newest dated text wins), then STATE.md.
If a ruling covers it, apply it and cite the number. Not an escalation.

## 2. Route

| Question | Goes to | Never |
|---|---|---|
| Money arithmetic, prices, fees, pay, tax, a charge going live | Sharath | Guessed or built around |
| Signing, a person's consent, an outside send, a key or secret | Sharath | Done by an agent |
| Two of Sharath's rulings disagree | Sharath | Picked silently |
| Architecture, batching, which package first, a deploy | Pax | Decided by the builder |
| Acceptance: does it work in production | The tester | Claimed from tests |
| Wording, layout, a default with no money or legal effect | Settled by the rules (`etyme-flow` proposes; the lead records it) | Sent to Sharath |
| A skill step cannot be done as written | Log in `docs/plans/skill-escalations.md`; fix the skill | Patched silently |

## 3. One card
Under 12 words of question, then: the choice, what the record already says
(numbers), one recommendation, the cost of waiting. Plain English. No code.

> **Start charging on day 61, by the day?** Record: 175, 177 say "proration to
> the day". Recommend: yes. Waiting: billing cannot ship.

## 4. Park and keep working
Mark the item WAITING in STATE.md with the card's date. Move to the next
package. **Never build around an open money or legal question** (Pax,
2026-12-08): no default, no placeholder that would charge, pay or sign.

## 5. Record the answer
The answer goes to its decision file in the person's own words, CLAUDE.md gets
its one-to-four lines in the same commit, and the parked item resumes.

## Open today (do not build around)
- Day 61: when the first paid month starts after the 60 free days.
- Recording a payment: who may mark an invoice paid; second person.
- The cap band for a contract billed by the day or the month.

## Calls
`etyme-guardrails` first.
