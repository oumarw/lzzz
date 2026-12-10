// Central place for runtime configuration read from Vite env variables.
// See .env.example. Empty values mean "not connected yet".

const env = import.meta.env;

export const config = {
  supabaseUrl: (env.VITE_SUPABASE_URL as string | undefined)?.trim() || '',
  supabaseAnonKey: (env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '',
  aiEndpoint: (env.VITE_AI_ENDPOINT as string | undefined)?.trim() || '',
};

export const isSupabaseConfigured = Boolean(config.supabaseUrl && config.supabaseAnonKey);
export const isAiConfigured = Boolean(config.aiEndpoint);
