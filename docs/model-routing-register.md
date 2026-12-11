# Model routing register: what to set in production

Record 148 (2026-12-02), under records 81, 96, 125 and 141. Direction from
Pax, via the owner (Sharath).

Today production has no `ETYME_MODEL_REGISTER` and no keys, so Ask Etyme
answers from the rules alone. Nothing below changes that until Sharath
sets the values.

## The twin's lanes (decision 210, 2026-12-10)

The requirements pack governs where it differs from 148 below.

| Lane | Tier | Engine | Task kinds |
|---|---|---|---|
| Volume | LOW | DeepSeek | mining, extraction, sorting, first drafts; the free starter allowance |
| Judgment | HIGH | Claude | customer-facing work, grading, decisions, money-adjacent work |

- **ChatGPT is out**, as a primary and as a spare. The register refuses
  any entry whose id or label names ChatGPT or its provider, and names
  it on the health page. Adding it back needs a new ruling. The
  `openai-compatible` adapter is a wire protocol that DeepSeek speaks; it
  stays.
  It is also caught by its reasoning models' ids (o1, o3-mini), by the
  name of its key or base-address variable, and by a base address that
  points at its provider.
- **One model per workflow run.** A call carrying `workflowPin` is
  answered only by that model: no fallback, no escalation. Routing
  changes between runs. A pin never lifts an account with no bundle
  onto the judgment lane: that call stops and asks for a bundle.
- **Free starter allowance.** Platform setting
  `AI_STARTER_ALLOWANCE_MICROS`, default 2,000,000 ($2, the low end of the
  pack's ~$2–3). Without a paid bundle every task runs on the volume
  lane until the allowance is spent; then AI stops with a sentence and the
  link to buy a bundle. A paid bundle unlocks the judgment lane. AI is
  never metered and never in the tier price. The firm's own key stays.
  The own key is the route that would answer, never the caller's word.
  With no bundle, an own route that fails is not replaced by Etyme's
  model. A paid bundle never moves a consequential skill off the high
  tier.
- **The serving model** is written on every ledger row (`AgentRun.model`),
  answered or failed.
- **Memory** is assembled per tenant from the record (ledger, working
  memory, action log, with maintained summaries); another tenant's entry
  is never included (`assembleMemory`).
- Tenant data still goes only to a US-hosted model under a DPA. DeepSeek
  is not one, so a starter call on tenant data finds no admitted model
  and says "Not configured" until Pax rules (see below).

## Who is served by what (record 148)

| Who asks | Data class | Tier | Provider |
|---|---|---|---|
| A signed-out visitor | NON_SENSITIVE only | LOW | DeepSeek |
| A signed-in tenant | TENANT_BUSINESS | LOW | Anthropic (US) |
| A tenant answer with low confidence | TENANT_BUSINESS | HIGH | Anthropic (US) |
| A tenant with its own route | its route's | its route's | its own model, first |
| Lane C data | none | none | no model, ever |

- A signed-out question that the mask would change at all goes to no
  model. The rules answer.
- Tenant data never goes to DeepSeek. The register refuses any DeepSeek
  entry offered tenant data.
- Every Anthropic call sends `inference_geo: "us"`.
- "Low confidence" for Ask Etyme means the answer holds a number that the
  data it was given does not hold.
- A signed-out answer is never escalated.

## Prices

Prices were read on 2026-12-02 from the providers' own pages:

- DeepSeek: https://api-docs.deepseek.com/quick_start/pricing (base URL from
  https://api-docs.deepseek.com/)
- Anthropic: https://platform.claude.com/docs/en/about-claude/pricing

Prices are dollars per million tokens.

- **DeepSeek `deepseek-flash`.** The register uses the peak rates: input
  (cache miss) $0.30, input (cache hit) $0.006, output $1.20. The page says
  off-peak is half; the register does not model off-peak, so the cost
  ledger may overstate an off-peak call.
- **Anthropic.** Each price is the base price × 1.1, because US-only
  processing (`inference_geo: "us"`) costs 1.1 times the base.
  - `claude-haiku-5-5` (LOW): $0.11 in, $0.55 out, cache hit $0.011.
    Above 100,000 prompt tokens: $0.55 in, $2.75 out. The ledger charges
    the whole call at the higher rate when the prompt is longer than
    100,000 tokens (`price.over`).
  - `claude-sonnet-5-5` (HIGH): $2.20 in, $11.00 out, cache hit $0.11.
    Record 141 names no HIGH model, so the coordinator's default stands.

Values still to fill:

| Field | Value |
|---|---|
| Anthropic `dpaSignedOn` | TO_FILL: not supplied. Sharath to supply. |

**Until the Anthropic DPA date is filled, both Anthropic entries are left
out of the register.** Tenant business data goes only to a US-hosted model
under a signed agreement (record 125). Until then, signed-in Ask Etyme
says "Not configured" and the rules answer. The health page lists the
dropped entries.

## The value of `ETYME_MODEL_REGISTER`

Replace `TO_FILL_YYYY-MM-DD` with the signed date, in the form `2026-12-01`,
before you set it.

```json
[
  {
    "id": "deepseek-flash",
    "label": "DeepSeek",
    "adapter": "openai-compatible",
    "tier": "LOW",
    "classes": ["NON_SENSITIVE"],
    "region": "NOT-STATED",
    "dpaSignedOn": null,
    "keyEnv": "DEEPSEEK_API_KEY",
    "baseUrlEnv": "DEEPSEEK_BASE_URL",
    "price": { "in": 0.30, "out": 1.20, "cacheRead": 0.006 }
  },
  {
    "id": "claude-haiku-5-5",
    "label": "Anthropic",
    "adapter": "sdk",
    "tier": "LOW",
    "classes": ["TENANT_BUSINESS"],
    "region": "US",
    "dpaSignedOn": "TO_FILL_YYYY-MM-DD",
    "keyEnv": "ANTHROPIC_API_KEY",
    "price": { "in": 0.11, "out": 0.55, "cacheRead": 0.011,
               "over": { "inputTokens": 100000, "in": 0.55, "out": 2.75 } }
  },
  {
    "id": "claude-sonnet-5-5",
    "label": "Anthropic",
    "adapter": "sdk",
    "tier": "HIGH",
    "classes": ["TENANT_BUSINESS"],
    "region": "US",
    "dpaSignedOn": "TO_FILL_YYYY-MM-DD",
    "keyEnv": "ANTHROPIC_API_KEY",
    "price": { "in": 2.20, "out": 11.00, "cacheRead": 0.11 }
  }
]
```

DeepSeek's region and agreement are recorded as follows:

- **Region:** the provider does not state one. It is not hosted in the US
  under any Etyme agreement. The register value is `NOT-STATED`.
- **DPA:** none, written as "no DPA", with `dpaSignedOn: null`.

## The variables Sharath fills

| Variable | What it holds |
|---|---|
| `ETYME_MODEL_REGISTER` | The JSON above, with the DPA date filled |
| `ANTHROPIC_API_KEY` | The Anthropic key |
| `DEEPSEEK_API_KEY` | The DeepSeek key |
| `DEEPSEEK_BASE_URL` | `https://api.deepseek.com` |

`ETYME_ROUTING_POLICY` stays unset. Ask Etyme's tenant questions start on
LOW because the `ask.answer` skill is a low-tier skill, and the signed-out
row is LOW by default.

## What is not built

- **No signed-out Ask Etyme door.** No page sends a signed-out question to
  a model yet. The storefront ask box only notifies the firm. The gateway
  path is built and tested. The door is a new public route, and it needs
  an owner and a ruling.
- **Off-peak DeepSeek pricing** is not modeled. See the Prices section.
- **The `PublicModelPrompt` table** is new. A deploy must push the schema
  before the first signed-out call. Until then the call is still
  ledgered, but its prompt-log write fails and staff are told.
