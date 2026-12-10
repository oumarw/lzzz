import { useState } from 'react';
import { useI18n } from '../i18n';
import Icon from './Icon';
import type { Quiz } from '../services/types';

interface Props {
  quiz: Quiz;
  dir: 'rtl' | 'ltr';
  note?: string;
  onFinish?: (correct: number, total: number, answers: number[]) => void;
  onNew: () => void;
}

const LETTERS = { ltr: ['A', 'B', 'C', 'D'], rtl: ['أ', 'ب', 'ج', 'د'] };

export default function QuizPlayer({ quiz, dir, note, onFinish, onNew }: Props) {
  const { t } = useI18n();
  const q = t.quiz;
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [answers, setAnswers] = useState<number[]>([]);
  const [done, setDone] = useState(false);

  const total = quiz.questions.length;
  const cur = quiz.questions[index];
  const correctCount = answers.filter((a, i) => a === quiz.questions[i].correctIndex).length;

  const check = () => {
    if (selected === null) return;
    setChecked(true);
    setAnswers((a) => [...a, selected]);
  };
  const next = () => {
    if (index + 1 < total) { setIndex(index + 1); setSelected(null); setChecked(false); }
    else { setDone(true); onFinish?.(correctCount, total, answers); }
  };
  const retry = () => { setIndex(0); setSelected(null); setChecked(false); setAnswers([]); setDone(false); };

  if (done) {
    const pct = Math.round((correctCount / total) * 100);
    return (
      <div className="quiz-done" dir={dir}>
        {note && <p className="sample-note">{note}</p>}
        <div className="score-ring" style={{ ['--p' as string]: pct }}>
          <span><b>{correctCount}</b>/{total}</span>
        </div>
        <h2>{q.scoreTitle}: {pct}%</h2>
        <div className="actions center">
          <button className="btn btn-primary" onClick={retry}><Icon name="refresh" />{q.retry}</button>
          <button className="btn btn-ghost" onClick={onNew}><Icon name="plus" />{q.newQuiz}</button>
        </div>
        <h3 className="review-title">{q.review}</h3>
        <ol className="review">
          {quiz.questions.map((qq, i) => {
            const ok = answers[i] === qq.correctIndex;
            return (
              <li key={i} className={ok ? 'ok' : 'bad'}>
                <strong>{qq.question}</strong>
                {!ok && <span>{q.yourAnswer}: {qq.options[answers[i]]}</span>}
                <span>{q.rightAnswer}: {qq.options[qq.correctIndex]}</span>
                <small>{qq.explanation}</small>
              </li>
            );
          })}
        </ol>
      </div>
    );
  }

  return (
    <div className="quiz-play" dir={dir}>
      {note && <p className="sample-note">{note}</p>}
      <div className="quiz-top">
        <span className="quiz-title">{quiz.title}</span>
        <span className="quiz-count">{q.question} {index + 1} {q.of} {total}</span>
      </div>
      <div className="progress" aria-hidden="true"><span style={{ width: `${((index + (checked ? 1 : 0)) / total) * 100}%` }} /></div>
      <h2 className="q-text">{cur.question}</h2>
      <div className="options" role="radiogroup" aria-label={cur.question}>
        {cur.options.map((opt, i) => {
          let state = '';
          if (checked && i === cur.correctIndex) state = 'is-right';
          else if (checked && i === selected) state = 'is-wrong';
          else if (!checked && i === selected) state = 'is-picked';
          return (
            <button key={i} type="button" role="radio" aria-checked={selected === i} disabled={checked}
              className={`option ${state}`} onClick={() => setSelected(i)}>
              <span className="opt-letter">{state === 'is-right' ? <Icon name="ok" size={16} /> : state === 'is-wrong' ? <Icon name="x" size={16} /> : LETTERS[dir][i]}</span>
              <span>{opt}</span>
            </button>
          );
        })}
      </div>
      {checked && (
        <div className={`feedback ${selected === cur.correctIndex ? 'ok' : 'bad'}`} role="status">
          <strong>{selected === cur.correctIndex ? q.correct : q.wrong}</strong>
          <p><b>{q.explanation}:</b> {cur.explanation}</p>
        </div>
      )}
      <div className="actions">
        {!checked
          ? <button className="btn btn-primary" disabled={selected === null} onClick={check}>{q.check}</button>
          : <button className="btn btn-primary" onClick={next}>{index + 1 < total ? q.next : q.finish} <Icon name="arrow" className="flip" /></button>}
      </div>
    </div>
  );
}
