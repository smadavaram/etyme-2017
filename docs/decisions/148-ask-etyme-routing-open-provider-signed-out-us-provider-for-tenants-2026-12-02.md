# 148. Ask Etyme's routing: the open provider signed out, the US provider for tenants — 2026-12-02

Pax (architect), via the owner (Sharath), on 2026-12-02. Records 81, 96,
125 and 141 govern this record.

## The ruling

1. DeepSeek serves the LOW tier for Ask Etyme. It answers signed-out
   (free, public) questions only, and only data of class NON_SENSITIVE.
   Signed-out text reaches it only after the masking step. A question
   that the mask would change goes to neither provider, and the rules
   answer. Its register entry:
   - classes: NON_SENSITIVE only;
   - region: not US;
   - DPA: "no DPA".
2. Anthropic serves LOW and HIGH for signed-in tenant questions. An answer
   with low confidence, or a draft with consequences, escalates to
   Anthropic HIGH. A tenant's own routes (BYOK) still come first. Tenant
   business data goes only to US-hosted routes under a DPA. Lane C data
   reaches no model, ever.
3. Provider names, keys and base URLs never appear in code. The register
   names the variables that hold them. The adapter uses plain fetch and
   adds no new dependency.
4. When no key is set, the gateway answers "Not configured" and the rules
   answer. Nothing fails hard.
5. Prices are fields in the register. They were read from the providers'
   pages on 2026-12-02. The Anthropic DPA date was not supplied, and
   Sharath is to supply it.

Coordinator, the same day: Anthropic's API is global unless a request asks
for US processing. So every Anthropic call sends `inference_geo: "us"`,
and the register prices are the base price × 1.1. The low model charges a
higher rate for prompts over 100,000 tokens, and the ledger charges that
rate.

## What was built (etyme-architect, 2026-12-02)

- **The signed-out path in `callModel` now sends.** Before this, it was
  refused because the prompt log needed a person. It now does this:
  - uses the data class NON_SENSITIVE, whatever the caller says;
  - refuses any text the mask would change;
  - logs the prompt to the new `PublicModelPrompt` table, on tenant #0;
  - writes the ledger row on tenant #0, with the model and cost.

  It never escalates.
- **The `openai-compatible` adapter.** It uses plain fetch. It reads the
  key and the base URL from the variables named in `keyEnv` and
  `baseUrlEnv`.
- **The SDK adapter** sends `inference_geo: "us"` for every model entered
  as US.
- **`price.over`** holds the long-prompt price step.
- **Ask Etyme escalates.** `ask.answer` may now escalate. Its inline key
  fails an answer that holds a number the data does not hold.
- **What to set in production:** `docs/model-routing-register.md`.

**Not built:** a signed-out Ask Etyme door. No public route calls the
model yet. Until the DPA date is set, the Anthropic entries are left out
of the register, so signed-in questions read "Not configured" and the
rules answer.
