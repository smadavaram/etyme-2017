---
name: etyme-fable-review
description: Adversarial review of money or security code by the strongest model — find defects by lens, two skeptics try to refute each, keep only confirmed ones. ALWAYS use before any money, billing, payroll, bank, permission or cross-tenant package is called built.
metadata: { author: etyme, layer: "block", decision: "187" }
---

# Fable review

1. Lenses (one reviewer each): arithmetic (rounding, proration, caps, dates),
   rules of record (cite the decision), security (who may, cross-tenant,
   refusal logged first, idempotency), ledger integrity, screens against routes.
2. Each finding needs file:line, a worked failing example, the rule it breaks.
3. Two skeptics per finding try to refute it (one traces the code, one checks the
   rulings). Confirmed only when both fail to refute.
4. Read only. Fixes go back to `etyme-work-package` step 3.
5. Report: confirmed (by severity), split votes, refuted count.

Run as a workflow with model `fable` on every agent. Calls `etyme-guardrails`.
