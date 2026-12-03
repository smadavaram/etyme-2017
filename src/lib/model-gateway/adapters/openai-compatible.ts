/**
 * The adapter for a model that speaks the common chat-completions format
 * (`adapter: "openai-compatible"` in the register). Plain fetch, no
 * dependency. The base address and the key are both read from the
 * environment, by the variable NAMES the register entry gives
 * (`baseUrlEnv`, `keyEnv`); neither is ever in code. A test hands in its
 * own fetch, so no test reaches the network.
 */
import type { ModelAdapter } from '../call'

type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>

export function openAiCompatibleAdapter(fetchFn?: Fetch): ModelAdapter {
  return {
    async call(model, req, env) {
      const key = model.keyEnv ? env[model.keyEnv]?.trim() : undefined
      if (!key) throw new Error(`${model.label} has no key set.`)
      const base = model.baseUrlEnv ? env[model.baseUrlEnv]?.trim() : undefined
      if (!base) throw new Error(`${model.label} has no base address set.`)
      const f = fetchFn ?? (globalThis.fetch as unknown as Fetch)
      const res = await f(`${base.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: model.id,
          max_tokens: req.maxTokens,
          stream: false,
          messages: [...(req.system ? [{ role: 'system', content: req.system }] : []), { role: 'user', content: req.prompt }],
        }),
      })
      if (!res.ok) throw new Error(`${model.label} answered ${res.status}.`)
      const body = await res.json()
      const text = String(body?.choices?.[0]?.message?.content ?? '')
      const u = body?.usage
      // A cache hit is priced apart where the provider says how many prompt tokens hit it.
      const hit = typeof u?.prompt_cache_hit_tokens === 'number' ? u.prompt_cache_hit_tokens : null
      const usage = u
        ? {
            input_tokens: hit !== null ? Math.max(0, (u.prompt_tokens ?? 0) - hit) : u.prompt_tokens ?? null,
            output_tokens: u.completion_tokens ?? null,
            ...(hit !== null ? { cache_read_input_tokens: hit } : {}),
          }
        : null
      return { text, usage }
    },
  }
}
