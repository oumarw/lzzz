import type { SupabaseClient } from '@supabase/supabase-js';
import { config, isSupabaseConfigured } from './config';

// The Supabase client is loaded lazily so the app works (and stays light)
// before a project is connected. Returns null when not configured.
let clientPromise: Promise<SupabaseClient | null> | null = null;

export function getSupabase(): Promise<SupabaseClient | null> {
  if (!isSupabaseConfigured) return Promise.resolve(null);
  if (!clientPromise) {
    clientPromise = import('@supabase/supabase-js').then(({ createClient }) =>
      createClient(config.supabaseUrl, config.supabaseAnonKey, {
        auth: { persistSession: true, autoRefreshToken: true },
      }),
    );
  }
  return clientPromise;
}
