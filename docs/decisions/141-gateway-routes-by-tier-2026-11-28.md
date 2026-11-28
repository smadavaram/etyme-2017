# 141. The gateway routes models by tier — 2026-11-28

Pax (architect), Nov 28. Free surfaces run on a low-cost open model; the
product's paid and trial work runs on the stronger tier. Built as gateway
policy: rules as data, changeable per tier without a code change.

| Who is asking | Tier |
|---|---|
| A signed-out visitor on a door, the free course, lead-stage questions | Low-cost open model |
| A signed-in free learner | Low-cost open model |
| A trial tenant (the 60 free days) | Stronger tier for its own assistant and agent work; low-cost only for bulk low-stakes steps inside a chain |
| A paid tenant | Stronger tier by default |
| A tenant with its own key | Its own key overrides everything for that tenant |

- **Escalation:** a low-confidence answer, or any draft with consequences,
  routes up to the stronger tier. Money, signing and decisions about a
  person stay human whatever the model.
- **Free surfaces answer from public content and the firm's public record
  view only.** A free-tier call never touches tenant-private data. Lane C
  is never in any model's context.
- **Metering is unchanged:** every action is ledgered, and the ledger row
  records which model served it, as the cost basis.

Pax named the models by family ("DeepSeek-class" for the low-cost open
tier, Claude for the stronger tier). Following record 125, code names a
tier, never a model: the provider for each tier is a setting per
environment. This keeps record 125's data lanes: tenant business data goes
only to a provider under a data processing agreement, and confidential
data never reaches the low-cost provider without the tenant's opt-in
(record 96).
