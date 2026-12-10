// Supabase Edge Function: study-ai
// Runs the three AI features server-side so the AI provider key never reaches the browser.
//
// Deploy (pick an AI provider, see providers.ts):
//   supabase secrets set AI_PROVIDER=gemini AI_API_KEY=<free key from aistudio.google.com>
//   (or: supabase secrets set ANTHROPIC_API_KEY=sk-ant-...)
//   supabase functions deploy study-ai --no-verify-jwt
// Optional secrets:
//   AI_MODEL=...                     model id (default depends on the provider)
//   ALLOWED_ORIGINS=https://a.com,…  only these sites may call the function (default: any)
//   REQUIRE_AUTH=true                refuse guests (default: guests allowed, with a lower limit)
//   DAILY_LIMIT_USER=60              AI requests per signed-in student per day
//   DAILY_LIMIT_GUEST=15             AI requests per guest IP address per day
// Limits need supabase/migrations/0002_saved_items.sql (table ai_usage + use_ai_quota()).
// Then set VITE_AI_ENDPOINT=https://<project-ref>.supabase.co/functions/v1/study-ai
//
// Request body: { task: 'summarize' | 'explain' | 'quiz' | 'ocr', language: 'fr'|'ar'|'en', ...task fields }
// explain with { stream: true } answers with a plain-text stream (the reply as it is written).
// ocr takes { images: [{ mediaType, data (base64) }] } (max 4) and returns { text }.
// Provider calls live in providers.ts (Anthropic, Gemini, or any OpenAI-compatible API).

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { complete, configError, ProviderError, streamText, type Part, type ToolSpec } from './providers.ts';

const MAX_INPUT_CHARS = 60_000;
const MAX_BODY_BYTES = 6_000_000; // room for a few page images (ocr)
const MAX_OCR_IMAGES = 4;
const REQUIRE_AUTH = Deno.env.get('REQUIRE_AUTH') === 'true';
const LIMIT_USER = Number(Deno.env.get('DAILY_LIMIT_USER') ?? 60);
const LIMIT_GUEST = Number(Deno.env.get('DAILY_LIMIT_GUEST') ?? 15);
const ALLOWED = (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map((s) => s.trim()).filter(Boolean);

// Provided automatically to every Supabase Edge Function.
const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', {
  auth: { persistSession: false },
});

function corsFor(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') ?? '';
  const allow = !ALLOWED.length ? '*' : ALLOWED.includes(origin) ? origin : ALLOWED[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

/** The signed-in student's id, or null for a guest (anon key or no token). */
async function userIdFrom(req: Request): Promise<string | null> {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  return error ? null : data.user?.id ?? null;
}

/** Counts this request against the daily limit. Fails open if the migration is missing. */
async function withinQuota(key: string, limit: number): Promise<boolean> {
  const { data, error } = await admin.rpc('use_ai_quota', { p_key: key, p_limit: limit });
  if (error) { console.error('quota check skipped:', error.message); return true; }
  return data === true;
}

const LANG_NAME: Record<string, string> = { fr: 'French', ar: 'Modern Standard Arabic', en: 'English' };

const BASE_SYSTEM = `You are StudyMate, a patient study assistant for university students in Mauritania.
Students study mainly in French and Arabic, sometimes English. Be accurate; if the course text is unclear
or you are unsure, say so rather than inventing facts. Use examples that are familiar to students in
Mauritania and West Africa when it helps.`;

type Json = Record<string, unknown>;

const callModel = complete;

function clip(text: unknown): string {
  const s = String(text ?? '').trim();
  if (!s) throw new HttpError(400, 'Empty input');
  return s.slice(0, MAX_INPUT_CHARS);
}

class HttpError extends Error { constructor(public status: number, msg: string) { super(msg); } }

async function summarize(body: Json) {
  const lang = LANG_NAME[String(body.language)] ?? 'French';
  const length = String(body.length ?? 'medium');
  const words = length === 'short' ? '80-120' : length === 'detailed' ? '300-450' : '150-250';
  return callModel({
    system: `${BASE_SYSTEM}\nWrite everything in ${lang}, whatever the language of the course text.`,
    messages: [{ role: 'user', content: `Summarize this course content for revision. Summary of about ${words} words, 4-8 key points, and up to 8 key terms with short definitions.\n\n<course>\n${clip(body.text)}\n</course>` }],
    tool: {
      name: 'save_summary',
      description: 'Return the structured summary.',
      input_schema: {
        type: 'object',
        required: ['title', 'summary', 'keyPoints', 'keyTerms'],
        properties: {
          title: { type: 'string', description: 'Short title for the lesson' },
          summary: { type: 'string' },
          keyPoints: { type: 'array', items: { type: 'string' } },
          keyTerms: { type: 'array', items: { type: 'object', required: ['term', 'definition'], properties: { term: { type: 'string' }, definition: { type: 'string' } } } },
        },
      },
    },
  });
}

function explainPrompt(body: Json) {
  const lang = LANG_NAME[String(body.language)] ?? 'French';
  const level = String(body.level ?? 'simple');
  const levelText = level === 'advanced' ? 'at an upper-undergraduate level, precise and complete'
    : level === 'standard' ? 'at a first-year university level'
    : 'in very simple language, as if to a beginner, with one everyday analogy';
  const subject = body.subject ? `The subject is ${String(body.subject).slice(0, 100)}. ` : '';
  const messages = (Array.isArray(body.messages) ? body.messages : [])
    .slice(-20)
    .map((m: Json) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: clip(m.content) })) as
    { role: 'user' | 'assistant'; content: string }[];
  if (!messages.length || messages[messages.length - 1].role !== 'user') throw new HttpError(400, 'Last message must be from the user');
  return {
    system: `${BASE_SYSTEM}\nYou are a tutor. ${subject}Explain ${levelText}. Go step by step, use short paragraphs and end with a one-line check question. Reply in ${lang} unless the student writes in another language.`,
    messages,
    maxTokens: 1500,
  };
}

async function explain(body: Json) {
  const reply = await callModel(explainPrompt(body));
  return { reply };
}

/** Streams the tutor's reply as plain text, whatever the provider's event format. */
async function explainStream(body: Json, headers: Record<string, string>): Promise<Response> {
  const stream = await streamText(explainPrompt(body));
  return new Response(stream, {
    headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache' },
  });
}

/** Reads the text in photos or scanned pages (OCR), keeping the original language. */
async function ocr(body: Json) {
  const images = (Array.isArray(body.images) ? body.images : []) as Json[];
  if (!images.length || images.length > MAX_OCR_IMAGES) throw new HttpError(400, `Send 1 to ${MAX_OCR_IMAGES} images`);
  const content: Part[] = images.map((img): Part => {
    const mediaType = String(img.mediaType);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mediaType) || typeof img.data !== 'string') {
      throw new HttpError(400, 'Invalid image');
    }
    return { type: 'image', mediaType, data: img.data };
  });
  content.push({
    type: 'text',
    text: 'Transcribe all the text in these course pages, in reading order (right-to-left for Arabic). ' +
      'Keep the original language and wording; do not translate, summarize or comment. ' +
      'Keep headings and list items on their own lines; write formulas in plain text. ' +
      'Separate pages with a blank line. If a page has no readable text, skip it.',
  });
  const text = await callModel({
    system: 'You are a precise OCR engine for university course material in French, Arabic and English. Output only the transcribed text.',
    messages: [{ role: 'user', content }],
    maxTokens: 4000 * images.length,
    vision: true,
  });
  return { text };
}


async function quiz(body: Json) {
  const lang = LANG_NAME[String(body.language)] ?? 'French';
  const count = Math.min(Math.max(Number(body.count) || 5, 3), 15);
  const difficulty = ['easy', 'medium', 'hard'].includes(String(body.difficulty)) ? body.difficulty : 'medium';
  const out = await callModel({
    system: `${BASE_SYSTEM}\nWrite everything in ${lang}. Questions must be answerable from the course text only.`,
    messages: [{ role: 'user', content: `Create ${count} ${difficulty} multiple-choice questions from this course. Exactly 4 options each, one correct, plausible distractors, and a one or two sentence explanation.\n\n<course>\n${clip(body.text)}\n</course>` }],
    maxTokens: 4000,
    tool: {
      name: 'save_quiz',
      description: 'Return the quiz.',
      input_schema: {
        type: 'object',
        required: ['title', 'questions'],
        properties: {
          title: { type: 'string' },
          questions: {
            type: 'array',
            items: {
              type: 'object',
              required: ['question', 'options', 'correctIndex', 'explanation'],
              properties: {
                question: { type: 'string' },
                options: { type: 'array', items: { type: 'string' }, minItems: 4, maxItems: 4 },
                correctIndex: { type: 'integer', minimum: 0, maximum: 3 },
                explanation: { type: 'string' },
              },
            },
          },
        },
      },
    },
  }) as Json;
  // Validate before returning so the client never renders a broken question.
  const questions = (out.questions as Json[] ?? []).filter((q) =>
    Array.isArray(q.options) && q.options.length === 4 && Number.isInteger(q.correctIndex) &&
    (q.correctIndex as number) >= 0 && (q.correctIndex as number) < 4);
  if (!questions.length) throw new Error('Quiz generation failed');
  return { title: out.title, questions };
}

Deno.serve(async (req) => {
  const cors = corsFor(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const json = (status: number, data: unknown) =>
    new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });
  const missing = configError();
  if (missing) { console.error(missing); return json(500, { error: 'AI service not configured' }); }

  if (ALLOWED.length && !ALLOWED.includes(req.headers.get('origin') ?? '')) return json(403, { error: 'Origin not allowed' });
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return json(413, { error: 'Request too large' });

  // Who is asking: signed-in students get a personal daily limit, guests a smaller one per IP.
  // (Results are saved by the app itself, through row-level security, not here.)
  const userId = await userIdFrom(req);
  if (!userId && REQUIRE_AUTH) return json(401, { error: 'Sign-in required' });
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  const allowed = await withinQuota(userId ?? `ip:${ip}`, userId ? LIMIT_USER : LIMIT_GUEST);
  if (!allowed) return json(429, { error: 'Daily limit reached' });

  try {
    const body = await req.json() as Json;
    switch (body.task) {
      case 'summarize': return json(200, await summarize(body));
      case 'explain': return body.stream ? await explainStream(body, cors) : json(200, await explain(body));
      case 'ocr': return json(200, await ocr(body));
      case 'quiz': return json(200, await quiz(body));
      default: return json(400, { error: 'Unknown task' });
    }
  } catch (e) {
    // The provider's own rate limit (e.g. a free tier) is shown to the student like the daily limit.
    if (e instanceof ProviderError && e.status === 429) { console.error(e.message); return json(429, { error: 'AI provider busy, try later' }); }
    const status = e instanceof HttpError ? e.status : 500;
    console.error(e);
    return json(status, { error: status === 500 ? 'AI request failed' : (e as Error).message });
  }
});
