// AI providers for the study-ai function. Pick one with secrets:
//
//   Google Gemini (has a free tier):   AI_PROVIDER=gemini     AI_API_KEY=<key from aistudio.google.com>
//   Anthropic Claude (paid):           AI_PROVIDER=anthropic  AI_API_KEY=sk-ant-...   (ANTHROPIC_API_KEY also works)
//   Any OpenAI-compatible API          AI_PROVIDER=openai     AI_API_KEY=...  AI_BASE_URL=https://.../v1
//     (Groq, OpenRouter, Mistral, a local server…)
//
// Optional: AI_MODEL (main model), AI_VISION_MODEL (model used to read images, defaults to AI_MODEL).
// Without AI_PROVIDER: Anthropic if ANTHROPIC_API_KEY is set, otherwise Gemini.

type Json = Record<string, unknown>;

export type Part = { type: 'text'; text: string } | { type: 'image'; mediaType: string; data: string };
export interface Msg { role: 'user' | 'assistant'; content: string | Part[] }
export interface ToolSpec { name: string; description: string; input_schema: Json }
export interface AiRequest { system: string; messages: Msg[]; tool?: ToolSpec; maxTokens?: number; vision?: boolean }

const env = (k: string) => Deno.env.get(k)?.trim() || '';

const ANTHROPIC_KEY = env('ANTHROPIC_API_KEY');
export const PROVIDER = (env('AI_PROVIDER') || (ANTHROPIC_KEY ? 'anthropic' : 'gemini')).toLowerCase();
const KEY = env('AI_API_KEY') || (PROVIDER === 'anthropic' ? ANTHROPIC_KEY : '');

const DEFAULTS: Record<string, { base: string; model: string }> = {
  anthropic: { base: 'https://api.anthropic.com/v1', model: 'claude-sonnet-5-5' },
  // "latest" aliases follow Google's current Flash model, which has a free tier.
  gemini: { base: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-flash-latest' },
  openai: { base: 'https://api.openai.com/v1', model: '' },
};
const D = DEFAULTS[PROVIDER] ?? DEFAULTS.openai;
const BASE = (env('AI_BASE_URL') || D.base).replace(/\/+$/, '');
const MODEL = env('AI_MODEL') || D.model;
const VISION_MODEL = env('AI_VISION_MODEL') || MODEL;

/** Null when ready, otherwise what is missing (shown in the function logs and as a 500). */
export function configError(): string | null {
  if (!KEY) return PROVIDER === 'anthropic' ? 'ANTHROPIC_API_KEY (or AI_API_KEY) is not set' : 'AI_API_KEY is not set';
  if (!MODEL) return 'AI_MODEL is not set';
  return null;
}

export class ProviderError extends Error {
  constructor(public status: number, detail: string) { super(`AI provider error ${status}: ${detail.slice(0, 500)}`); }
}

/* ---------------- Anthropic ---------------- */

function anthropicBody(r: AiRequest, stream: boolean) {
  const messages = r.messages.map((m) => ({
    role: m.role,
    content: typeof m.content === 'string' ? m.content : m.content.map((p) => p.type === 'text'
      ? { type: 'text', text: p.text }
      : { type: 'image', source: { type: 'base64', media_type: p.mediaType, data: p.data } }),
  }));
  return {
    model: MODEL,
    max_tokens: r.maxTokens ?? 2000,
    system: r.system,
    messages,
    ...(stream ? { stream: true } : {}),
    ...(r.tool ? { tools: [r.tool], tool_choice: { type: 'tool', name: r.tool.name } } : {}),
  };
}

function anthropicFetch(r: AiRequest, stream: boolean) {
  return fetch(`${BASE}/messages`, {
    method: 'POST',
    headers: { 'x-api-key': KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify(anthropicBody(r, stream)),
  });
}

/* ---------------- OpenAI-compatible (Gemini, Groq, OpenRouter, …) ---------------- */

function openaiBody(r: AiRequest, stream: boolean) {
  const messages = [
    { role: 'system', content: r.system },
    ...r.messages.map((m) => ({
      role: m.role,
      content: typeof m.content === 'string' ? m.content : m.content.map((p) => p.type === 'text'
        ? { type: 'text', text: p.text }
        : { type: 'image_url', image_url: { url: `data:${p.mediaType};base64,${p.data}` } }),
    })),
  ];
  return {
    model: r.vision ? VISION_MODEL : MODEL,
    max_tokens: r.maxTokens ?? 2000,
    messages,
    ...(stream ? { stream: true } : {}),
    ...(r.tool ? {
      tools: [{ type: 'function', function: { name: r.tool.name, description: r.tool.description, parameters: r.tool.input_schema } }],
      tool_choice: { type: 'function', function: { name: r.tool.name } },
    } : {}),
  };
}

function openaiFetch(r: AiRequest, stream: boolean) {
  return fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify(openaiBody(r, stream)),
  });
}

/** Some providers answer in plain text instead of calling the tool: accept JSON there too. */
function parseJsonLoose(text: string): Json {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('No structured output returned');
  return JSON.parse(t.slice(start, end + 1));
}

/* ---------------- Public API ---------------- */

/** One answer: the tool's arguments (JSON) when a tool is given, otherwise text. */
export async function complete(r: AiRequest): Promise<Json | string> {
  const anthropic = PROVIDER === 'anthropic';
  const res = await (anthropic ? anthropicFetch(r, false) : openaiFetch(r, false));
  if (!res.ok) throw new ProviderError(res.status, await res.text());
  const data = await res.json();

  if (anthropic) {
    if (r.tool) {
      const block = data.content.find((b: Json) => b.type === 'tool_use');
      if (block) return block.input as Json;
      return parseJsonLoose(data.content.filter((b: Json) => b.type === 'text').map((b: Json) => b.text).join(''));
    }
    return data.content.filter((b: Json) => b.type === 'text').map((b: Json) => b.text).join('\n');
  }

  const msg = data.choices?.[0]?.message ?? {};
  if (r.tool) {
    const call = (msg.tool_calls ?? [])[0];
    if (call?.function?.arguments) {
      const args = call.function.arguments;
      return typeof args === 'string' ? JSON.parse(args) : args;
    }
    return parseJsonLoose(String(msg.content ?? ''));
  }
  const content = msg.content;
  return Array.isArray(content) ? content.map((p: Json) => p.text ?? '').join('') : String(content ?? '');
}

/** The answer as a stream of plain-text chunks, whatever the provider's event format. */
export async function streamText(r: AiRequest): Promise<ReadableStream<Uint8Array>> {
  const anthropic = PROVIDER === 'anthropic';
  const upstream = await (anthropic ? anthropicFetch(r, true) : openaiFetch(r, true));
  if (!upstream.ok || !upstream.body) throw new ProviderError(upstream.status, await upstream.text());

  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = '';
  const textOf = (ev: Json): string => {
    if (anthropic) {
      const delta = ev.delta as Json | undefined;
      if (ev.type === 'error') throw new Error('AI stream error');
      return ev.type === 'content_block_delta' && delta?.type === 'text_delta' ? String(delta.text) : '';
    }
    const choice = (ev.choices as Json[] | undefined)?.[0];
    const delta = choice?.delta as Json | undefined;
    return typeof delta?.content === 'string' ? delta.content : '';
  };

  return upstream.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      buffer += decoder.decode(chunk, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const raw of lines) {
        const line = raw.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        let ev: Json;
        try { ev = JSON.parse(payload); } catch { continue; } // keep-alive or partial line
        try {
          const text = textOf(ev);
          if (text) controller.enqueue(encoder.encode(text));
        } catch (e) { controller.error(e); return; }
      }
    },
  }));
}
