import { config, isAiConfigured } from '../lib/config';
import { getSupabase } from '../lib/supabase';
import type {
  ChatMessage, Difficulty, ExplainLevel, Lang, Quiz, SummaryLength, SummaryResult,
} from './types';

/**
 * AI service — the only place the frontend talks to the AI backend.
 *
 * The browser never calls an AI provider directly (that would expose the API key).
 * Instead it POSTs { task, ...payload } to VITE_AI_ENDPOINT — by default the
 * Supabase Edge Function in supabase/functions/study-ai — which holds the key,
 * builds the prompt and returns JSON.
 *
 * There is no mock or simulated output: when no endpoint is configured, every
 * call throws AiNotConfiguredError and the UI says so.
 */

export class AiNotConfiguredError extends Error {
  constructor() {
    super('AI endpoint not configured');
    this.name = 'AiNotConfiguredError';
  }
}

export class AiRequestError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
    this.name = 'AiRequestError';
  }
}

export const aiAvailable = isAiConfigured;

async function request(task: string, payload: Record<string, unknown>, signal?: AbortSignal): Promise<Response> {
  if (!isAiConfigured) throw new AiNotConfiguredError();

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  // If the student is signed in, forward their Supabase session so the
  // function can enforce per-user limits and save history.
  const supabase = await getSupabase();
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token ?? config.supabaseAnonKey;
    headers.Authorization = `Bearer ${token}`;
    headers.apikey = config.supabaseAnonKey;
  }

  let res: Response;
  try {
    res = await fetch(config.aiEndpoint, {
      method: 'POST', headers, signal, body: JSON.stringify({ task, ...payload }),
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new AiRequestError('network');
  }
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try { msg = (await res.json()).error ?? msg; } catch { /* keep default */ }
    throw new AiRequestError(msg, res.status);
  }
  return res;
}

async function call<T>(task: string, payload: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  return (await (await request(task, payload, signal)).json()) as T;
}

export function summarize(
  input: { text: string; length: SummaryLength; language: Lang },
  signal?: AbortSignal,
) {
  return call<SummaryResult>('summarize', input, signal);
}

export function explain(
  input: { messages: ChatMessage[]; level: ExplainLevel; subject?: string; language: Lang },
  signal?: AbortSignal,
) {
  return call<{ reply: string }>('explain', input, signal);
}

/**
 * Tutor reply streamed as it is written: onText receives the whole reply so far.
 * Also works with a backend that answers in one JSON block ({ reply }).
 */
export async function explainStream(
  input: { messages: ChatMessage[]; level: ExplainLevel; subject?: string; language: Lang },
  onText: (soFar: string) => void,
  signal?: AbortSignal,
): Promise<{ reply: string }> {
  const res = await request('explain', { ...input, stream: true }, signal);
  if ((res.headers.get('content-type') ?? '').includes('application/json') || !res.body) {
    const { reply } = (await res.json()) as { reply: string };
    onText(reply);
    return { reply };
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let reply = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      reply += decoder.decode(value, { stream: true });
      onText(reply);
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new AiRequestError('network');
  }
  reply += decoder.decode();
  if (!reply.trim()) throw new AiRequestError('empty reply');
  return { reply };
}

/** Reads the text in up to 4 images (photos or scanned pages). */
export function ocrImages(
  images: { mediaType: string; data: string }[],
  signal?: AbortSignal,
) {
  return call<{ text: string }>('ocr', { images }, signal);
}

export function generateQuiz(
  input: { text: string; count: number; difficulty: Difficulty; language: Lang },
  signal?: AbortSignal,
) {
  return call<Quiz>('quiz', input, signal);
}
