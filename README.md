# StudyMate AI

A study companion for university students in Mauritania: a course summarizer, an AI tutor and a quiz generator, in **French, Arabic (right-to-left) and English**.

This is the **initial frontend**. The AI features are wired to a real service layer but show **"AI not connected yet"** until you plug in a backend. Nothing is simulated. The quiz page has a hand-written sample quiz that is clearly labelled as such, so you can try the quiz player.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check + production build in dist/
```

Requirements: Node 18+.

## Project structure

```
src/
  main.tsx, App.tsx          entry point + hash routing (#dashboard, #summarize, #quiz/<id>, #account …)
  i18n/                      fr.ts, ar.ts, en.ts dictionaries; I18nProvider sets <html lang/dir>
  lib/
    config.ts                reads VITE_* env vars; isAiConfigured / isSupabaseConfigured
    supabase.ts              lazy Supabase client (null until configured)
    router.ts                tiny hash router (#page/<saved item id>) + text hand-off between tools
    useSavedItem.ts          loads a saved summary / quiz / conversation from the URL
    useAiTask.ts             loading / error / cancel handling for AI calls
  services/
    ai.ts                    summarize(), explain(), generateQuiz() → POST to VITE_AI_ENDPOINT
    auth.ts                  Supabase magic-link sign-in, AuthProvider + useSession()
    profile.ts               student profile (name, university, field, language)
    repository.ts            history + saved items: LocalRepository (guests) / SupabaseRepository (signed in)
    extract.ts               PDF / DOCX / TXT → text, in the browser (pdfjs-dist, mammoth, loaded on demand)
    types.ts                 shared types (mirror the database tables)
    sampleQuiz.ts            labelled sample questions for the quiz player preview
  components/                AppShell, CourseInput (text + file import + drag-and-drop + OCR), GuestImport, QuizPlayer, …
  pages/                     Home, Dashboard, Summarizer, Tutor, QuizPage, Account
  styles/                    plain CSS, logical properties (margin-inline etc.) so RTL works everywhere
supabase/
  migrations/0001_init.sql   profiles, summaries, quizzes, quiz_attempts, tutor_conversations, activities + RLS
  migrations/0002_saved_items.sql  activities.ref_id (reopen items) + ai_usage / use_ai_quota() (daily limits)
  functions/study-ai/        Edge Function: summarize, explain (streamed), quiz, ocr; sign-in check, daily limits, CORS allow-list
```

## Connecting the AI

The browser never holds an AI key. The frontend POSTs `{ task, language, ... }` to `VITE_AI_ENDPOINT`, the Edge Function in `supabase/functions/study-ai`. It works with several AI providers (`providers.ts`):

| Provider | Cost | Secrets |
|---|---|---|
| **Google Gemini** (recommended to start) | free tier, with daily limits | `AI_PROVIDER=gemini` `AI_API_KEY=<key from aistudio.google.com>` |
| Anthropic Claude | paid per use | `ANTHROPIC_API_KEY=sk-ant-...` |
| Any OpenAI-compatible API (Groq, OpenRouter, Mistral…) | depends | `AI_PROVIDER=openai` `AI_API_KEY=...` `AI_BASE_URL=https://.../v1` `AI_MODEL=...` |

```bash
supabase secrets set AI_PROVIDER=gemini AI_API_KEY=your-gemini-key
# optional: AI_MODEL, AI_VISION_MODEL, ALLOWED_ORIGINS=https://your-site, REQUIRE_AUTH=true, DAILY_LIMIT_USER=60, DAILY_LIMIT_GUEST=15
supabase functions deploy study-ai --no-verify-jwt   # the function checks the student's token itself
```

Summaries and quizzes are requested as structured tool output; if a provider answers with JSON text instead, it is still accepted. Gemini's default model is `gemini-flash-latest`; set `AI_MODEL` to another model that has a free tier if Google changes it. Switching provider later is only a matter of changing the secrets.

Then in `.env.local` (or your host's environment variables):

```
VITE_AI_ENDPOINT=https://<project-ref>.supabase.co/functions/v1/study-ai
```

The function identifies signed-in students from their Supabase token and counts each request against a daily limit (per student, or per IP address for guests); over the limit it answers 429 and the app says "come back tomorrow". Set `REQUIRE_AUTH=true` to refuse guests, and `ALLOWED_ORIGINS` so only your site can call it.


## Connecting Supabase (auth + database)

1. Create a project and run `supabase/migrations/0001_init.sql` then `0002_saved_items.sql` (`supabase db push` or the SQL editor). Every table has row-level security, so students only see their own rows.
2. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to `.env.local` (see `.env.example`).
3. In Supabase → Authentication → URL Configuration, add your site URL (e.g. `http://localhost:5173`) to the redirect URLs. Students then sign in from **My account** (`#account`) with an email link and fill in their profile. While signed in, full summaries, quizzes (with attempts) and tutor conversations are saved to their tables and listed in `activities`; guests keep using this browser's storage. Every item in the dashboard history can be reopened or deleted.

## Importing course files

Students can import a **PDF, Word (.docx), text file or a photo of their notes** (button or drag-and-drop, up to 20 MB). Text is extracted in the browser, so the file never leaves the device; only the text is sent to the AI.

Scanned PDFs and photos have no text layer. The app then offers to **read them with the AI (OCR)**: pages are rendered in the browser to small JPEG images (max 1600 px, first 20 pages), sent 3 at a time to the `ocr` task, and the text is put in the editor for the student to check. Each batch counts against the daily AI limit. Printed Arabic and French text is read well; handwriting varies.

## Tutor replies in real time

The tutor asks for `{ task: 'explain', stream: true }`; the Edge Function forwards the provider's stream as plain text, and the reply appears word by word. A backend that answers with JSON (`{ reply }`) still works.

## Guest history after sign-in

When a student signs in on a browser that holds guest history, the dashboard offers to **add it to their account** (with original dates), or to ask later. Nothing moves without that click, since the browser may be shared.

## Deploying on Netlify

`netlify.toml` holds the build settings. On netlify.com: **Add new site → Import an existing project → GitHub**, pick this repository, keep the detected settings, and add the three `VITE_*` variables under **Site configuration → Environment variables** (then **Deploys → Trigger deploy**). Every push to `main` redeploys. Add the Netlify address to Supabase **Authentication → URL Configuration** and to the function's `ALLOWED_ORIGINS`.

## Languages and RTL

- French is the default. The app follows the browser language when it is Arabic or English, and remembers the student's choice.
- Choosing Arabic sets `<html dir="rtl" lang="ar">`. All layout uses CSS logical properties, and directional icons flip.
- Summaries can be written in a different language from the interface. For example, a student can use a French interface and get the summary in Arabic.
- To add a language, copy `src/i18n/en.ts`. TypeScript will flag any missing keys.

## Next steps

- Spaced-repetition review of missed quiz questions
- Export a summary as PDF for printing
