import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { PageHead } from '../components/AppShell';
import { AiNotice } from '../components/AiStatus';
import Segmented from '../components/Segmented';
import QuizPlayer from '../components/QuizPlayer';
import CourseInput from '../components/CourseInput';
import Icon from '../components/Icon';
import { Missing } from './Summarizer';
import { aiAvailable, generateQuiz } from '../services/ai';
import { repository } from '../services/repository';
import { sampleQuiz } from '../services/sampleQuiz';
import { useAiTask } from '../lib/useAiTask';
import { useSavedItem } from '../lib/useSavedItem';
import { handoff, replaceParam } from '../lib/router';
import type { Difficulty, Quiz } from '../services/types';
import '../styles/quiz.css';

const MIN = 200;

interface Playing { data: Quiz; sample: boolean; dir: 'rtl' | 'ltr'; activityId?: string; run: number }

export default function QuizPage({ openId = '' }: { openId?: string }) {
  const { t, lang, dir } = useI18n();
  const q = t.quiz;
  const saved = useSavedItem('quiz', openId);
  const [text, setText] = useState(() => handoff.take());
  const [count, setCount] = useState(5);
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [quiz, setQuiz] = useState<Playing | null>(null);
  const { run, loading, error } = useAiTask<Quiz>();
  const top = useRef<HTMLDivElement>(null);

  // Opening a saved quiz from the history: play it again.
  useEffect(() => {
    if (saved.status !== 'ready') return;
    const d = saved.data;
    setQuiz({ data: d, sample: false, dir: d.language === 'ar' ? 'rtl' : 'ltr', activityId: saved.item.id, run: 0 });
  }, [saved]);

  const canSubmit = aiAvailable && text.trim().length >= MIN && !loading;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    const r = await run((signal) => generateQuiz({ text, count, difficulty, language: lang }, signal));
    if (!r) return;
    let activityId: string | undefined;
    try {
      const item = await repository.add({ kind: 'quiz', title: r.title }, { kind: 'quiz', data: { ...r, language: lang, difficulty } });
      activityId = item.id;
      replaceParam('quiz', item.id);
    } catch { /* the quiz can still be played */ }
    setQuiz({ data: r, sample: false, dir, activityId, run: 0 });
    top.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const startSample = () => { setQuiz({ data: sampleQuiz[lang], sample: true, dir, run: 0 }); top.current?.scrollIntoView({ behavior: 'smooth' }); };

  return (
    <>
      <div ref={top} />
      <PageHead icon="check" title={q.title} sub={q.sub} />
      <div style={{ marginBottom: 20 }}><AiNotice /></div>
      {saved.status === 'missing' && <Missing />}

      {saved.status === 'loading' ? (
        <div className="card result-empty"><span className="spinner" /><p>{t.saved.loading}</p></div>
      ) : quiz ? (
        <div className="card quiz-card">
          <QuizPlayer key={`${quiz.data.title}-${quiz.sample}-${quiz.run}`} quiz={quiz.data} dir={quiz.dir}
            note={quiz.sample ? q.sampleNote : undefined}
            onFinish={(correct, total, answers) => {
              if (quiz.activityId) repository.update(quiz.activityId, { score: { correct, total } }, undefined, answers).catch(() => {});
            }}
            onNew={() => { setQuiz(null); if (openId || quiz.activityId) replaceParam('quiz', ''); }} />
        </div>
      ) : (
        <div className="tool">
          <form className="card tool-form" onSubmit={submit}>
            <CourseInput id="quiz-text" label={q.inputLabel} placeholder={q.placeholder} value={text} onChange={setText} min={MIN} />
            <div className="row">
              <Segmented label={q.count} value={count} onChange={setCount}
                options={[5, 10, 15].map((n) => ({ value: n, label: String(n) }))} />
              <Segmented label={q.difficulty} value={difficulty} onChange={setDifficulty}
                options={[{ value: 'easy', label: q.easy }, { value: 'medium', label: q.medium }, { value: 'hard', label: q.hard }]} />
            </div>
            {error && <div className="error-box" role="alert">{error}</div>}
            <div className="actions">
              <button className="btn btn-primary" type="submit" disabled={!canSubmit}>
                {loading ? <><span className="spinner" />{q.working}</> : <><Icon name="spark" />{q.submit}</>}
              </button>
            </div>
          </form>

          <section className="card result">
            <div className="result-empty">
              <Icon name="check" size={44} />
              <p>{q.sub}</p>
              <button className="btn btn-ghost" onClick={startSample}>{q.sampleBtn}</button>
              <p className="hint">{q.sampleNote}</p>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
