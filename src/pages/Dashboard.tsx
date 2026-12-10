import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { PageHead } from '../components/AppShell';
import Icon from '../components/Icon';
import GuestImport from '../components/GuestImport';
import { repository } from '../services/repository';
import { aiAvailable } from '../services/ai';
import { authAvailable, useAuth, useSession } from '../services/auth';
import { useProfile } from '../services/profile';
import { href } from '../lib/router';
import type { ActivityItem, Lang } from '../services/types';

const ROUTE_OF = { summary: 'summarize', tutor: 'tutor', quiz: 'quiz' } as const;
const PAGE = 12;
import '../styles/dashboard.css';

export const locale = (l: Lang) => (l === 'ar' ? 'ar-u-nu-latn' : l === 'fr' ? 'fr-FR' : 'en-GB');

export default function Dashboard() {
  const { t, lang } = useI18n();
  const d = t.dash;
  const session = useSession();
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [shown, setShown] = useState(PAGE);

  const removeItem = async (id: string) => {
    const before = items;
    setItems((all) => all.filter((i) => i.id !== id));
    try { await repository.remove(id); } catch { setItems(before); setLoadError(true); }
  };

  const { ready } = useAuth();
  const profile = useProfile();
  const [loadError, setLoadError] = useState(false);

  // Reload when the student signs in or out: history moves between this browser and their account.
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!ready) return;
    setLoadError(false);
    repository.list().then(setItems).catch(() => { setItems([]); setLoadError(true); });
  }, [ready, session?.user.id, reload]);

  const summaries = items.filter((i) => i.kind === 'summary').length;
  const tutor = items.filter((i) => i.kind === 'tutor').length;
  const quizzes = items.filter((i) => i.kind === 'quiz' && i.score);
  const avg = quizzes.length
    ? Math.round((quizzes.reduce((s, q) => s + q.score!.correct / q.score!.total, 0) / quizzes.length) * 100)
    : null;
  const fmt = new Intl.DateTimeFormat(locale(lang), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  const stats = [
    { label: d.statSummaries, value: String(summaries), icon: 'doc' },
    { label: d.statQuestions, value: String(tutor), icon: 'chat' },
    { label: d.statQuizzes, value: String(quizzes.length), icon: 'check' },
    { label: d.statAvg, value: avg === null ? '—' : `${avg}%`, icon: 'spark' },
  ];
  const quick = [
    { href: '#summarize', icon: 'doc', title: t.home.f1Title, text: t.home.f1Text },
    { href: '#tutor', icon: 'chat', title: t.home.f2Title, text: t.home.f2Text },
    { href: '#quiz', icon: 'check', title: t.home.f3Title, text: t.home.f3Text },
  ];
  const name = profile?.full_name?.split(' ')[0] || session?.user.email?.split('@')[0];

  return (
    <>
      <PageHead icon="grid" title={name ? `${d.hello}, ${name}` : d.helloGuest} sub={d.sub} />

      <GuestImport onDone={() => setReload((n) => n + 1)} />

      <section className="quick" aria-label={d.quickTitle}>
        {quick.map((q, i) => (
          <a key={q.href} href={q.href} className={`quick-card card${i === 0 ? ' quick-main' : ''}`}>
            <span className="quick-icon"><Icon name={q.icon} size={24} /></span>
            <span className="quick-text"><strong>{q.title}</strong><span>{q.text}</span></span>
            <Icon name="arrow" className="flip quick-arrow" />
          </a>
        ))}
      </section>

      <section className="stats">
        {stats.map((s) => (
          <div key={s.label} className="stat card">
            <Icon name={s.icon} size={20} />
            <span className="stat-value">{s.value}</span>
            <span className="stat-label">{s.label}</span>
          </div>
        ))}
      </section>

      <div className="dash-cols">
        <section className="card recent">
          <div className="recent-head">
            <h2>{d.recentTitle}</h2>
            {items.length > 0 && !confirming && (
              <button className="btn btn-ghost small" onClick={() => setConfirming(true)}><Icon name="trash" size={16} />{d.clear}</button>
            )}
          </div>
          {confirming && (
            <div className="confirm">
              <span>{session ? d.clearConfirmAccount : d.clearConfirm}</span>
              <div className="actions">
                <button className="btn btn-primary small" onClick={async () => { await repository.clear(); setItems([]); setConfirming(false); }}>{d.yes}</button>
                <button className="btn btn-ghost small" onClick={() => setConfirming(false)}>{d.cancel}</button>
              </div>
            </div>
          )}
          {loadError && <div className="error-box" role="alert">{t.common.error}</div>}
          {items.length === 0 ? (
            <div className="recent-empty"><Icon name="bulb" size={32} /><p>{d.empty}</p></div>
          ) : (
            <ul className="recent-list">
              {items.slice(0, shown).map((i) => (
                <li key={i.id}>
                  <a className="recent-link" href={href(ROUTE_OF[i.kind], i.id)} title={d.open}>
                    <span className={`kind kind-${i.kind}`}><Icon name={i.kind === 'summary' ? 'doc' : i.kind === 'tutor' ? 'chat' : 'check'} size={18} /></span>
                    <span className="recent-title"><strong>{i.title}</strong><small>{d.kind[i.kind]} · {fmt.format(new Date(i.createdAt))}</small></span>
                    {i.score && <span className="score">{i.score.correct}/{i.score.total}</span>}
                  </a>
                  <button className="icon-btn" onClick={() => removeItem(i.id)} aria-label={`${d.remove}: ${i.title}`} title={d.remove}>
                    <Icon name="trash" size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {items.length > shown && (
            <button className="btn btn-ghost small more" onClick={() => setShown((n) => n + PAGE * 2)}>{d.showMore} ({items.length - shown})</button>
          )}
        </section>

        <aside className="dash-side">
          <section className="card conn">
            <h2>{d.setupTitle}</h2>
            <div className="conn-row">
              <Icon name="spark" />
              <span>{d.setupAi}</span>
              <span className={`pill ${aiAvailable ? 'pill-on' : 'pill-off'}`}><span className="dot" />{aiAvailable ? d.connected : d.notConnected}</span>
            </div>
            <div className="conn-row">
              <Icon name="cloud" />
              <span>{d.setupDb}</span>
              <span className={`pill ${authAvailable ? 'pill-on' : 'pill-off'}`}><span className="dot" />{authAvailable ? d.connected : d.notConnected}</span>
            </div>
            <p className="hint">{authAvailable && session ? t.status.dbOn : t.status.dbOff}</p>
            {authAvailable && !session && (
              <a href="#account" className="btn btn-ghost small"><Icon name="user" size={16} />{t.nav.signIn}</a>
            )}
          </section>
          <section className="card tip">
            <h2><Icon name="bulb" size={20} /> {d.tips}</h2>
            <p>{d.tipText}</p>
          </section>
        </aside>
      </div>
    </>
  );
}
