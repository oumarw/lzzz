import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { PageHead } from '../components/AppShell';
import { AiNotice } from '../components/AiStatus';
import Segmented from '../components/Segmented';
import Icon from '../components/Icon';
import { aiAvailable, explainStream } from '../services/ai';
import { repository } from '../services/repository';
import { useAiTask } from '../lib/useAiTask';
import { useSavedItem } from '../lib/useSavedItem';
import { replaceParam } from '../lib/router';
import { Missing } from './Summarizer';
import type { ChatMessage, ExplainLevel, Lang } from '../services/types';
import '../styles/tutor.css';

export default function Tutor({ openId = '' }: { openId?: string }) {
  const { t, lang } = useI18n();
  const saved = useSavedItem('tutor', openId);
  const tt = t.tutor;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [level, setLevel] = useState<ExplainLevel>('simple');
  const [subject, setSubject] = useState('');
  const [partial, setPartial] = useState('');
  // Activity id of this conversation once saved; later replies update the same item.
  const activityId = useRef<string | null>(null);
  const convLang = useRef<Lang>(lang);
  const end = useRef<HTMLDivElement>(null);
  const { run, loading, error } = useAiTask<{ reply: string }>();

  // Resuming a saved conversation.
  useEffect(() => {
    if (saved.status !== 'ready') return;
    const d = saved.data;
    setMessages(d.messages);
    if (d.subject) setSubject(d.subject);
    if (d.level) setLevel(d.level);
    convLang.current = d.language;
    activityId.current = saved.item.id;
  }, [saved]);

  useEffect(() => {
    if (messages.length || loading) end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading, partial]);

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || loading || !aiAvailable) return;
    const next: ChatMessage[] = [...messages, { role: 'user', content: q }];
    setMessages(next);
    setDraft('');
    setPartial('');
    const r = await run((signal) =>
      explainStream({ messages: next, level, subject: subject || undefined, language: lang }, setPartial, signal));
    setPartial('');
    if (!r) return;
    const all: ChatMessage[] = [...next, { role: 'assistant', content: r.reply }];
    setMessages(all);
    const payload = { kind: 'tutor' as const, data: { messages: all, subject: subject || undefined, level, language: convLang.current } };
    try {
      if (activityId.current) {
        await repository.update(activityId.current, {}, payload);
      } else {
        const item = await repository.add({ kind: 'tutor', title: q.slice(0, 80) }, payload);
        activityId.current = item.id;
        replaceParam('tutor', item.id);
      }
    } catch { /* the conversation stays on screen even if saving fails */ }
  };

  const reset = () => {
    setMessages([]);
    activityId.current = null;
    convLang.current = lang;
    replaceParam('tutor', '');
  };

  return (
    <>
      <PageHead icon="chat" title={tt.title} sub={tt.sub}
        aside={messages.length > 0 ? <button className="btn btn-ghost" onClick={reset}><Icon name="plus" />{tt.newChat}</button> : undefined} />
      <div style={{ marginBottom: 20 }}><AiNotice /></div>
      {saved.status === 'missing' && <Missing />}

      <div className="card chat">
        <div className="chat-controls">
          <Segmented label={tt.level} value={level} onChange={setLevel}
            options={[{ value: 'simple', label: tt.simple }, { value: 'standard', label: tt.standard }, { value: 'advanced', label: tt.advanced }]} />
          <div className="field subject">
            <label className="label" htmlFor="subject">{tt.subject}</label>
            <input id="subject" type="text" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={tt.subjectPh} />
          </div>
        </div>

        <div className="chat-log" aria-live="polite" aria-busy={loading}>
          {messages.length === 0 ? (
            <div className="chat-empty">
              <span className="chat-empty-icon"><Icon name="bulb" size={28} /></span>
              <h2>{tt.emptyTitle}</h2>
              <p className="hint">{tt.suggestions}</p>
              <div className="chips">
                {[tt.q1, tt.q2, tt.q3].map((q) => (
                  <button key={q} className="chip" onClick={() => (aiAvailable ? send(q) : setDraft(q))}>{q}</button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m, i) => (
              <div key={i} className={`msg msg-${m.role}`}>
                <span className="msg-who">{m.role === 'user' ? tt.you : tt.tutor}</span>
                <div className="msg-body" dir="auto">{m.content}</div>
              </div>
            ))
          )}
          {loading && (partial
            ? <div className="msg msg-assistant"><span className="msg-who">{tt.tutor}</span><div className="msg-body streaming" dir="auto">{partial}</div></div>
            : <div className="msg msg-assistant"><span className="msg-who">{tt.tutor}</span><div className="msg-body typing"><span /><span /><span /><span className="sr-only">{tt.thinking}</span></div></div>)}
          {error && <div className="error-box" role="alert">{error}</div>}
          <div ref={end} />
        </div>

        <form className="composer" onSubmit={(e) => { e.preventDefault(); send(draft); }}>
          <label className="sr-only" htmlFor="ask">{tt.placeholder}</label>
          <textarea id="ask" rows={2} value={draft} placeholder={tt.placeholder} dir="auto"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(draft); } }} />
          <button className="btn btn-primary send" type="submit" disabled={!aiAvailable || !draft.trim() || loading} aria-label={tt.send}>
            <Icon name="send" className="flip" /><span>{tt.send}</span>
          </button>
        </form>
      </div>
    </>
  );
}
