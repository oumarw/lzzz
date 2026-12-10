import { useEffect, useState } from 'react';
import { getSupabase } from '../lib/supabase';
import { useSession } from './auth';
import type { Lang } from './types';

/** Mirrors public.profiles (supabase/migrations/0001_init.sql). */
export interface Profile {
  full_name: string;
  university: string;
  field_of_study: string;
  preferred_language: Lang;
}

export const emptyProfile = (lang: Lang): Profile => ({
  full_name: '', university: '', field_of_study: '', preferred_language: lang,
});

export async function getProfile(): Promise<Partial<Profile> | null> {
  const sb = await getSupabase();
  if (!sb) return null;
  const { data, error } = await sb
    .from('profiles')
    .select('full_name, university, field_of_study, preferred_language')
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function saveProfile(p: Profile) {
  const sb = await getSupabase();
  if (!sb) throw new Error('Supabase not configured');
  const { data: u } = await sb.auth.getUser();
  if (!u.user) throw new Error('Not signed in');
  const clean = (s: string) => s.trim() || null;
  const { error } = await sb.from('profiles').upsert({
    id: u.user.id,
    full_name: clean(p.full_name),
    university: clean(p.university),
    field_of_study: clean(p.field_of_study),
    preferred_language: p.preferred_language,
  });
  if (error) throw error;
  window.dispatchEvent(new Event('studymate:profile'));
}

/** The signed-in student's profile, refreshed when it is saved. Null for guests. */
export function useProfile() {
  const session = useSession();
  const [profile, setProfile] = useState<Partial<Profile> | null>(null);
  useEffect(() => {
    if (!session) { setProfile(null); return; }
    let alive = true;
    const load = () => getProfile().then((p) => { if (alive) setProfile(p); }).catch(() => {});
    load();
    window.addEventListener('studymate:profile', load);
    return () => { alive = false; window.removeEventListener('studymate:profile', load); };
  }, [session?.user.id]);
  return profile;
}
