import { useEffect, useState, type FormEvent } from 'react';
import { useI18n, LANGS, dictionaries } from '../i18n';
import { PageHead } from '../components/AppShell';
import Icon from '../components/Icon';
import Segmented from '../components/Segmented';
import { authAvailable, signInWithEmail, signOut, useAuth } from '../services/auth';
import { emptyProfile, getProfile, saveProfile, type Profile } from '../services/profile';
import type { Lang } from '../services/types';
import '../styles/account.css';

// Suggestions only: students can type any institution.
const UNIVERSITIES = [
  'Université de Nouakchott',
  'Institut Supérieur du Numérique (SupNum)',
  'École Supérieure Polytechnique (ESP)',
  'Institut Supérieur de Comptabilité et d’Administration des Entreprises (ISCAE)',
  'Université Islamique d’Aïoun',
];

export default function Account() {
  const { t } = useI18n();
  const a = t.account;
  const { session, ready } = useAuth();

  return (
    <>
      <PageHead icon="user" title={a.title} sub={session ? a.subSignedIn : a.sub} />
      {!authAvailable ? <Unavailable /> : !ready ? null : session ? <ProfileForm email={session.user.email ?? ''} /> : <SignIn />}
    </>
  );
}

function Unavailable() {
  const { t } = useI18n();
  return (
    <div className="ai-notice account-narrow" role="status">
      <span className="ai-notice-icon"><Icon name="plug" /></span>
      <div>
        <strong>{t.status.authOff}</strong>
        <p>{t.account.unavailable}</p>
      </div>
    </div>
  );
}

function SignIn() {
  const { t } = useI18n();
  const a = t.account;
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setState('sending');
    try { await signInWithEmail(email.trim()); setState('sent'); } catch { setState('error'); }
  }

  if (state === 'sent') {
    return (
      <section className="card account-card account-narrow sent" role="status">
        <span className="sent-icon"><Icon name="mail" size={28} /></span>
        <h2>{a.sentTitle}</h2>
        <p>{a.sentText.replace('{email}', email.trim())}</p>
        <button className="btn btn-ghost" onClick={() => setState('idle')}>{a.otherEmail}</button>
      </section>
    );
  }

  return (
    <form className="card account-card account-narrow" onSubmit={submit}>
      <div className="field">
        <label className="label" htmlFor="email">{a.email}</label>
        <input id="email" type="email" autoComplete="email" inputMode="email" dir="ltr"
          placeholder={a.emailPh} value={email} onChange={(e) => setEmail(e.target.value)} required />
        <span className="hint">{a.emailHint}</span>
      </div>
      {state === 'error' && <div className="error-box" role="alert">{a.sendError}</div>}
      <button className="btn btn-primary" type="submit" disabled={!valid || state === 'sending'}>
        {state === 'sending' ? <><span className="spinner" />{a.sending}</> : <><Icon name="mail" />{a.send}</>}
      </button>
      <p className="hint">{a.guestNote}</p>
    </form>
  );
}

function ProfileForm({ email }: { email: string }) {
  const { t, lang, setLang } = useI18n();
  const a = t.account;
  const [p, setP] = useState<Profile>(() => emptyProfile(lang));
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  useEffect(() => {
    getProfile()
      .then((row) => {
        if (row) setP((cur) => ({
          full_name: row.full_name ?? '', university: row.university ?? '',
          field_of_study: row.field_of_study ?? '', preferred_language: row.preferred_language ?? cur.preferred_language,
        }));
      })
      .catch(() => setStatus('error'))
      .finally(() => setLoading(false));
  }, []);

  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => { setP((cur) => ({ ...cur, [k]: v })); setStatus('idle'); };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setStatus('saving');
    try {
      await saveProfile(p);
      setLang(p.preferred_language);
      setStatus('saved');
    } catch { setStatus('error'); }
  }

  return (
    <div className="account-cols">
      <form className="card account-card" onSubmit={submit} aria-busy={loading}>
        <h2>{a.profileTitle}</h2>
        <div className="field">
          <label className="label" htmlFor="full_name">{a.fullName}</label>
          <input id="full_name" type="text" autoComplete="name" value={p.full_name} disabled={loading}
            onChange={(e) => set('full_name', e.target.value)} maxLength={120} />
        </div>
        <div className="field">
          <label className="label" htmlFor="university">{a.university}</label>
          <input id="university" type="text" list="universities" value={p.university} disabled={loading}
            placeholder={a.universityPh} onChange={(e) => set('university', e.target.value)} maxLength={160} />
          <datalist id="universities">{UNIVERSITIES.map((u) => <option key={u} value={u} />)}</datalist>
        </div>
        <div className="field">
          <label className="label" htmlFor="field_of_study">{a.field}</label>
          <input id="field_of_study" type="text" value={p.field_of_study} disabled={loading}
            placeholder={a.fieldPh} onChange={(e) => set('field_of_study', e.target.value)} maxLength={120} />
        </div>
        <Segmented<Lang>
          label={a.prefLang}
          value={p.preferred_language}
          options={LANGS.map((l) => ({ value: l, label: dictionaries[l].meta.langName }))}
          onChange={(v) => set('preferred_language', v)}
        />
        {status === 'error' && <div className="error-box" role="alert">{a.saveError}</div>}
        <div className="actions">
          <button className="btn btn-primary" type="submit" disabled={loading || status === 'saving'}>
            {status === 'saving' ? <><span className="spinner" />{a.saving}</> : status === 'saved' ? <><Icon name="ok" />{a.saved}</> : a.save}
          </button>
        </div>
      </form>

      <aside className="card account-card account-side">
        <h2>{a.accountTitle}</h2>
        <div className="who">
          <span className="who-icon"><Icon name="user" size={22} /></span>
          <span dir="ltr" className="who-email">{email}</span>
        </div>
        <span className="pill pill-on"><span className="dot" />{t.status.dbOn}</span>
        <button className="btn btn-ghost" onClick={() => signOut()}><Icon name="logout" className="flip" />{a.signOut}</button>
      </aside>
    </div>
  );
}
