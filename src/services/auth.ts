import { createContext, createElement, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getSupabase } from '../lib/supabase';
import { isSupabaseConfigured } from '../lib/config';
import { go } from '../lib/router';
import { setRepositoryUser } from './repository';

/**
 * Authentication via Supabase (email magic link). Until Supabase is configured,
 * students use the app as guests and history stays in their browser.
 */

export const authAvailable = isSupabaseConfigured;

// Set when a magic link is sent, so the tab that opens the link lands on the
// account page (to finish the profile) instead of the home page.
const PENDING = 'studymate.pendingLogin';

interface AuthState { session: Session | null; ready: boolean }
const Ctx = createContext<AuthState>({ session: null, ready: !isSupabaseConfigured });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, ready: !isSupabaseConfigured });

  useEffect(() => {
    let unsub: (() => void) | undefined;
    getSupabase().then((sb) => {
      if (!sb) return;
      const { data } = sb.auth.onAuthStateChange((event, session) => {
        setRepositoryUser(Boolean(session));
        setState({ session, ready: true });
        if (event === 'SIGNED_IN' && session) {
          let pending = false;
          try { pending = localStorage.getItem(PENDING) === '1'; localStorage.removeItem(PENDING); } catch { /* ignore */ }
          if (pending) go('account');
        }
      });
      unsub = () => data.subscription.unsubscribe();
    });
    return () => unsub?.();
  }, []);

  return createElement(Ctx.Provider, { value: state }, children);
}

export function useSession() {
  return useContext(Ctx).session;
}

export function useAuth() {
  return useContext(Ctx);
}

export async function signInWithEmail(email: string) {
  const sb = await getSupabase();
  if (!sb) throw new Error('Supabase not configured');
  const { error } = await sb.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: window.location.origin + window.location.pathname },
  });
  if (error) throw error;
  try { localStorage.setItem(PENDING, '1'); } catch { /* ignore */ }
}

export async function signOut() {
  const sb = await getSupabase();
  await sb?.auth.signOut();
}
