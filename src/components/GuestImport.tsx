import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import Icon from './Icon';
import { useSession } from '../services/auth';
import { guestItemCount, importGuestHistory } from '../services/repository';

const LATER = 'studymate.guestImport.later';

/**
 * Shown on the dashboard after sign-in when this browser still holds guest history:
 * offers to move it into the account. Never moves anything without the student's click
 * (the browser may be shared, e.g. in a university computer room).
 */
export default function GuestImport({ onDone }: { onDone: () => void }) {
  const { t } = useI18n();
  const g = t.guest;
  const session = useSession();
  const [count, setCount] = useState(0);
  const [state, setState] = useState<'idle' | 'working' | 'done' | 'error'>('idle');
  const [progress, setProgress] = useState(0);
  const [moved, setMoved] = useState(0);

  useEffect(() => {
    let later = false;
    try { later = sessionStorage.getItem(LATER) === '1'; } catch { /* ignore */ }
    if (!session || later) { setCount(0); return; }
    guestItemCount().then(setCount).catch(() => setCount(0));
  }, [session?.user.id]);

  if (state === 'done') {
    return (
      <div className="guest-import done" role="status">
        <Icon name="ok" />
        <span>{g.done.replace('{n}', String(moved))}</span>
        <button className="icon-btn" onClick={() => setState('idle')} aria-label={t.dash.cancel}><Icon name="x" size={16} /></button>
      </div>
    );
  }
  if (!count) return null;

  const run = async () => {
    setState('working'); setProgress(0);
    try {
      const n = await importGuestHistory((done) => setProgress(done));
      setMoved(n); setCount(0); setState('done'); onDone();
    } catch {
      setState('error');
      guestItemCount().then(setCount).catch(() => {});
      onDone();
    }
  };
  const later = () => { try { sessionStorage.setItem(LATER, '1'); } catch { /* ignore */ } setCount(0); };

  return (
    <div className="guest-import" role="region" aria-label={g.title}>
      <Icon name="cloud" size={22} />
      <div className="guest-text">
        <strong>{g.title}</strong>
        <p>{g.text.replace('{n}', String(count))}</p>
        {state === 'error' && <p className="guest-error">{g.error}</p>}
      </div>
      <div className="actions">
        <button className="btn btn-primary small" onClick={run} disabled={state === 'working'}>
          {state === 'working' ? <><span className="spinner" />{progress}/{count}</> : <><Icon name="upload" size={16} />{g.move}</>}
        </button>
        {state !== 'working' && <button className="btn btn-ghost small" onClick={later}>{g.later}</button>}
      </div>
    </div>
  );
}
