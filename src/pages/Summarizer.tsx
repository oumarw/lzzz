import { useEffect, useState } from 'react';
import { LANGS, dictionaries, useI18n } from '../i18n';
import { PageHead } from '../components/AppShell';
import { AiNotice } from '../components/AiStatus';
import Segmented from '../components/Segmented';
import CourseInput from '../components/CourseInput';
import Icon from '../components/Icon';
import { aiAvailable, summarize } from '../services/ai';
import { repository } from '../services/repository';
import { useAiTask } from '../lib/useAiTask';
import { useSavedItem } from '../lib/useSavedItem';
import { go, handoff, replaceParam } from '../lib/router';
import type { Lang, SavedSummary, SummaryLength, SummaryResult } from '../services/types';

const MIN = 200;
const DRAFT = 'studymate.draft.summary';

export default function Summarizer({ openId = '' }: { openId?: string }) {
  const { t, lang } = useI18n();
  const s = t.sum;
  const saved = useSavedItem('summary', openId);
  const [text, setText] = useState(() => {
    if (openId) return '';
    try { return sessionStorage.getItem(DRAFT) || ''; } catch { return ''; }
  });
  const [length, setLength] = useState<SummaryLength>('medium');
  const [outLang, setOutLang] = useState<Lang>(lang);
  const [result, setResult] = useState<SummaryResult | null>(null);
  const [resultLang, setResultLang] = useState<Lang>(lang);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const { run, loading, error } = useAiTask<SummaryResult>();

  // Opening a saved summary: show it and put its course text back in the editor.
  useEffect(() => {
    if (saved.status !== 'ready') return;
    const d = saved.data;
    setResult(d); setResultLang(d.language); setOutLang(d.language);
    if (d.length) setLength(d.length);
    setText(d.sourceText ?? '');
    setSavedAt(saved.item.createdAt);
  }, [saved]);

  const update = (v: string) => {
    setText(v);
    try { sessionStorage.setItem(DRAFT, v); } catch { /* ignore */ }
  };
  const canSubmit = aiAvailable && text.trim().length >= MIN && !loading;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    const r = await run((signal) => summarize({ text, length, language: outLang }, signal));
    if (!r) return;
    setResult(r); setResultLang(outLang); setSavedAt(null);
    const data: SavedSummary = { ...r, language: outLang, length, sourceText: text };
    try {
      const item = await repository.add({ kind: 'summary', title: r.title }, { kind: 'summary', data });
      replaceParam('summarize', item.id);
      setSavedAt(item.createdAt);
    } catch { /* result stays on screen even if saving fails */ }
  };

  const copy = async () => {
    if (!result) return;
    const body = [result.title, '', result.summary, '', ...result.keyPoints.map((p) => `• ${p}`), '',
      ...result.keyTerms.map((k) => `${k.term}: ${k.definition}`)].join('\n');
    try { await navigator.clipboard.writeText(body); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* blocked */ }
  };

  const resultDir = resultLang === 'ar' ? 'rtl' : 'ltr';

  return (
    <>
      <PageHead icon="doc" title={s.title} sub={s.sub} />
      <div style={{ marginBottom: 20 }}><AiNotice /></div>
      {saved.status === 'missing' && <Missing />}
      <div className="tool">
        <form className="card tool-form" onSubmit={submit}>
          <CourseInput id="sum-text" label={s.inputLabel} placeholder={s.placeholder} value={text} onChange={update} min={MIN} />
          <div className="row">
            <Segmented label={s.length} value={length} onChange={setLength}
              options={[{ value: 'short', label: s.short }, { value: 'medium', label: s.medium }, { value: 'detailed', label: s.detailed }]} />
            <Segmented label={s.outLang} value={outLang} onChange={setOutLang}
              options={LANGS.map((l) => ({ value: l, label: dictionaries[l].meta.langName }))} />
          </div>
          {error && <div className="error-box" role="alert">{error}</div>}
          <div className="actions">
            <button className="btn btn-primary" type="submit" disabled={!canSubmit}>
              {loading ? <><span className="spinner" />{s.working}</> : <><Icon name="spark" />{s.submit}</>}
            </button>
            {text && <button className="btn btn-ghost" type="button" onClick={() => { update(''); setResult(null); setSavedAt(null); }}>{s.clear}</button>}
          </div>
        </form>

        <section className="card result" aria-live="polite" aria-busy={saved.status === 'loading'}>
          {!result ? (
            <div className="result-empty">
              {saved.status === 'loading' ? <span className="spinner" /> : <Icon name="doc" size={44} />}
              <p>{saved.status === 'loading' ? t.saved.loading : aiAvailable ? s.sub : t.status.aiOff}</p>
            </div>
          ) : (
            <div dir={resultDir} lang={resultLang} style={{ display: 'grid', gap: 20 }}>
              <h2>{result.title}</h2>
              <p style={{ whiteSpace: 'pre-line' }}>{result.summary}</p>
              {result.keyPoints.length > 0 && (
                <div><h3>{s.keyPoints}</h3><ul>{result.keyPoints.map((p, i) => <li key={i}>{p}</li>)}</ul></div>
              )}
              {result.keyTerms.length > 0 && (
                <div><h3>{s.keyTerms}</h3>
                  <dl className="terms">{result.keyTerms.map((k, i) => <div key={i}><dt>{k.term}</dt><dd>{k.definition}</dd></div>)}</dl>
                </div>
              )}
              <div className="actions" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
                <button className="btn btn-ghost" onClick={copy}><Icon name={copied ? 'ok' : 'copy'} />{copied ? s.copied : s.copy}</button>
                {text.trim().length >= MIN && (
                  <button className="btn btn-gold" onClick={() => { handoff.set(text); go('quiz'); }}><Icon name="check" />{s.makeQuiz}</button>
                )}
              </div>
              {savedAt && <span className="saved-note" dir={lang === 'ar' ? 'rtl' : 'ltr'}><Icon name="ok" size={14} />{t.saved.savedNote}</span>}
            </div>
          )}
        </section>
      </div>
    </>
  );
}

export function Missing() {
  const { t } = useI18n();
  return (
    <div className="card missing" role="status">
      <strong>{t.saved.missing}</strong>
      <a className="btn btn-ghost small" href="#dashboard"><Icon name="arrow" size={16} className="flip" />{t.saved.backToHistory}</a>
    </div>
  );
}
