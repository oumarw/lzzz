import { getSupabase } from '../lib/supabase';
import type { ActivityItem, ActivityPayload, SavedConversation, SavedQuiz, SavedSummary } from './types';

/**
 * Storage for the student's history and saved work.
 *
 * Guests: LocalRepository keeps everything in this browser only (localStorage).
 * Signed-in students: SupabaseRepository writes full items to `summaries`, `quizzes`
 * and `tutor_conversations`, plus a row in `activities` (with ref_id) for the
 * dashboard feed. Row-level security keeps each student's rows private.
 * AuthProvider calls setRepositoryUser() when the session changes; pages only
 * use the exported `repository`, which picks the right store on every call.
 */
export type NewActivity = Omit<ActivityItem, 'id' | 'createdAt'>;

export interface Repository {
  list(): Promise<ActivityItem[]>;
  add(item: NewActivity, payload?: ActivityPayload): Promise<ActivityItem>;
  update(id: string, patch: Partial<ActivityItem>, payload?: ActivityPayload, answers?: number[]): Promise<void>;
  get(id: string): Promise<{ item: ActivityItem; payload: ActivityPayload | null } | null>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
}

const KEY = 'studymate.activity.v1';
const PAYLOAD = 'studymate.payload.v1.';

function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

class LocalRepository implements Repository {
  private read(): ActivityItem[] {
    try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
  }
  private write(items: ActivityItem[]) {
    const kept = items.slice(0, 200);
    // Drop the saved content of items that fall off the end of the list.
    for (const old of items.slice(200)) this.dropPayload(old.id);
    try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* storage unavailable */ }
  }
  private savePayload(id: string, payload: ActivityPayload) {
    try { localStorage.setItem(PAYLOAD + id, JSON.stringify(payload)); } catch { /* quota full: keep the feed entry only */ }
  }
  private dropPayload(id: string) {
    try { localStorage.removeItem(PAYLOAD + id); } catch { /* ignore */ }
  }
  async list() { return this.read(); }
  async add(item: NewActivity, payload?: ActivityPayload) {
    const full: ActivityItem = { ...item, id: uid(), createdAt: new Date().toISOString() };
    if (payload) this.savePayload(full.id, payload);
    this.write([full, ...this.read()]);
    return full;
  }
  async update(id: string, patch: Partial<ActivityItem>, payload?: ActivityPayload) {
    if (payload) this.savePayload(id, payload);
    this.write(this.read().map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }
  async get(id: string) {
    const item = this.read().find((i) => i.id === id);
    if (!item) return null;
    let payload: ActivityPayload | null = null;
    try { payload = JSON.parse(localStorage.getItem(PAYLOAD + id) || 'null'); } catch { /* corrupt: treat as missing */ }
    return { item, payload };
  }
  async remove(id: string) {
    this.dropPayload(id);
    this.write(this.read().filter((i) => i.id !== id));
  }
  async clear() {
    for (const i of this.read()) this.dropPayload(i.id);
    this.write([]);
  }
}

const TABLE = { summary: 'summaries', quiz: 'quizzes', tutor: 'tutor_conversations' } as const;

type Row = {
  id: string; kind: ActivityItem['kind']; title: string; created_at: string;
  score_correct: number | null; score_total: number | null; ref_id: string | null;
};

const toItem = (r: Row): ActivityItem => ({
  id: r.id, kind: r.kind, title: r.title, createdAt: r.created_at,
  score: r.score_total ? { correct: r.score_correct ?? 0, total: r.score_total } : undefined,
});

function toTableRow(p: ActivityPayload, title: string): Record<string, unknown> {
  switch (p.kind) {
    case 'summary': return {
      title, source_text: p.data.sourceText, summary: p.data.summary,
      key_points: p.data.keyPoints, key_terms: p.data.keyTerms, language: p.data.language,
    };
    case 'quiz': return { title, questions: p.data.questions, difficulty: p.data.difficulty ?? null, language: p.data.language };
    case 'tutor': return {
      subject: p.data.subject ?? null, messages: p.data.messages, language: p.data.language, updated_at: new Date().toISOString(),
    };
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function fromTableRow(kind: ActivityItem['kind'], r: any): ActivityPayload {
  switch (kind) {
    case 'summary': return { kind, data: {
      title: r.title, summary: r.summary, keyPoints: r.key_points ?? [], keyTerms: r.key_terms ?? [],
      language: r.language, sourceText: r.source_text,
    } satisfies SavedSummary };
    case 'quiz': return { kind, data: {
      title: r.title, questions: r.questions ?? [], difficulty: r.difficulty ?? undefined, language: r.language,
    } satisfies SavedQuiz };
    case 'tutor': return { kind, data: {
      messages: r.messages ?? [], subject: r.subject ?? undefined, language: r.language,
    } satisfies SavedConversation };
  }
}

const COLS = 'id, kind, title, created_at, score_correct, score_total, ref_id';

/** Used while a student is signed in. Requires a signed-in user (RLS enforced). */
export class SupabaseRepository implements Repository {
  private async sb() {
    const sb = await getSupabase();
    if (!sb) throw new Error('Supabase not configured');
    return sb;
  }
  async list() {
    const sb = await this.sb();
    const { data, error } = await sb.from('activities').select(COLS).order('created_at', { ascending: false }).limit(200);
    if (error) throw error;
    return (data as Row[] ?? []).map(toItem);
  }
  async add(item: NewActivity, payload?: ActivityPayload) {
    return this.insert(item, payload);
  }
  /** createdAt keeps the original date when guest history is moved into the account. */
  async insert(item: NewActivity, payload?: ActivityPayload, createdAt?: string) {
    const sb = await this.sb();
    let refId: string | null = null;
    if (payload) {
      const row = { ...toTableRow(payload, item.title), ...(createdAt ? { created_at: createdAt } : {}) };
      const { data, error } = await sb.from(TABLE[payload.kind]).insert(row).select('id').single();
      if (error) throw error;
      refId = data.id;
    }
    const { data, error } = await sb
      .from('activities')
      .insert({
        kind: item.kind, title: item.title, ref_id: refId,
        score_correct: item.score?.correct ?? null, score_total: item.score?.total ?? null,
        ...(createdAt ? { created_at: createdAt } : {}),
      })
      .select('id, created_at')
      .single();
    if (error) throw error;
    return { ...item, id: data.id, createdAt: data.created_at };
  }
  async update(id: string, patch: Partial<ActivityItem>, payload?: ActivityPayload, answers?: number[]) {
    const sb = await this.sb();
    const row: Record<string, unknown> = {};
    if (patch.title) row.title = patch.title;
    if (patch.score) { row.score_correct = patch.score.correct; row.score_total = patch.score.total; }
    const { data: act, error } = await sb.from('activities').update(row).eq('id', id).select(COLS).single();
    if (error) throw error;
    const refId = (act as Row).ref_id;
    if (refId && payload) {
      const { error: e2 } = await sb.from(TABLE[payload.kind]).update(toTableRow(payload, (act as Row).title)).eq('id', refId);
      if (e2) throw e2;
    }
    if (refId && patch.score && answers && (act as Row).kind === 'quiz') {
      await sb.from('quiz_attempts').insert({
        quiz_id: refId, answers, score_correct: patch.score.correct, score_total: patch.score.total,
      });
    }
  }
  async get(id: string) {
    const sb = await this.sb();
    const { data, error } = await sb.from('activities').select(COLS).eq('id', id).maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const row = data as Row;
    let payload: ActivityPayload | null = null;
    if (row.ref_id) {
      const { data: full } = await sb.from(TABLE[row.kind]).select('*').eq('id', row.ref_id).maybeSingle();
      if (full) payload = fromTableRow(row.kind, full);
    }
    return { item: toItem(row), payload };
  }
  async remove(id: string) {
    const sb = await this.sb();
    const { data } = await sb.from('activities').select('kind, ref_id').eq('id', id).maybeSingle();
    const { error } = await sb.from('activities').delete().eq('id', id);
    if (error) throw error;
    if (data?.ref_id) await sb.from(TABLE[data.kind as ActivityItem['kind']]).delete().eq('id', data.ref_id);
  }
  async clear() {
    const sb = await this.sb();
    const { data } = await sb.auth.getUser();
    if (!data.user) return;
    const uid = data.user.id;
    await sb.from('activities').delete().eq('user_id', uid);
    await Promise.all(Object.values(TABLE).map((t) => sb.from(t).delete().eq('user_id', uid)));
  }
}

const local = new LocalRepository();
const remote = new SupabaseRepository();
let signedIn = false;

/** Called by AuthProvider whenever the Supabase session appears or disappears. */
export function setRepositoryUser(isSignedIn: boolean) {
  signedIn = isSignedIn;
}

const current = (): Repository => (signedIn ? remote : local);

export const repository: Repository = {
  list: () => current().list(),
  add: (item, payload) => current().add(item, payload),
  update: (id, patch, payload, answers) => current().update(id, patch, payload, answers),
  get: (id) => current().get(id),
  remove: (id) => current().remove(id),
  clear: () => current().clear(),
};

/** How many items a guest saved in this browser (shown after sign-in, to offer moving them). */
export async function guestItemCount() {
  return (await local.list()).length;
}

/**
 * Copies the guest history of this browser into the signed-in student's account, oldest
 * first with original dates, then empties the browser copy. Items already copied are
 * removed one by one, so a retry after a network error does not duplicate them.
 */
export async function importGuestHistory(onProgress?: (done: number, total: number) => void) {
  const items = (await local.list()).slice().reverse();
  let done = 0;
  for (const item of items) {
    const saved = await local.get(item.id);
    await remote.insert({ kind: item.kind, title: item.title, score: item.score }, saved?.payload ?? undefined, item.createdAt);
    await local.remove(item.id);
    onProgress?.(++done, items.length);
  }
  return done;
}
