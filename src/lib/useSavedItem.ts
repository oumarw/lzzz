import { useEffect, useState } from 'react';
import { useAuth } from '../services/auth';
import { repository } from '../services/repository';
import type { ActivityItem, ActivityPayload } from '../services/types';

type Kind = ActivityPayload['kind'];
type PayloadOf<K extends Kind> = Extract<ActivityPayload, { kind: K }>['data'];

export type SavedState<K extends Kind> =
  | { status: 'none' }
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'ready'; item: ActivityItem; data: PayloadOf<K> };

/** Loads a saved summary / quiz / conversation by activity id (from the URL). */
export function useSavedItem<K extends Kind>(kind: K, id: string): SavedState<K> {
  const { ready } = useAuth();
  const [state, setState] = useState<SavedState<K>>(id ? { status: 'loading' } : { status: 'none' });

  useEffect(() => {
    if (!id) { setState({ status: 'none' }); return; }
    if (!ready) return;
    let alive = true;
    repository.get(id)
      .then((r) => {
        if (!alive) return;
        if (r && r.payload && r.payload.kind === kind) setState({ status: 'ready', item: r.item, data: r.payload.data } as SavedState<K>);
        else setState({ status: 'missing' });
      })
      .catch(() => alive && setState({ status: 'missing' }));
    return () => { alive = false; };
  }, [id, kind, ready]);

  return state;
}
