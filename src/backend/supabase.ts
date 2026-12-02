import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { BackendError } from './errors.ts';

let browserClient: SupabaseClient | undefined;

function isAllowedSupabaseUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') return true;
    return parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  } catch {
    return false;
  }
}

export function getSupabase(): SupabaseClient {
  if (browserClient) return browserClient;
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !publishableKey) throw new BackendError('configuration', 'Supabase public environment variables are missing.');
  if (!isAllowedSupabaseUrl(url)) throw new BackendError('configuration', 'Supabase project configuration is invalid.');
  browserClient = createClient(url, publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  return browserClient;
}
