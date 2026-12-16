import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

export const isConfigured = !SUPABASE_URL.includes('YOUR-PROJECT');

export const supabase = createClient(
  isConfigured ? SUPABASE_URL : 'https://example.supabase.co',
  isConfigured ? SUPABASE_ANON_KEY : 'missing',
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } },
);

export function lobbyUrl() {
  return new URL('forum.html', location.href).href;
}

export function loginUrl() {
  return new URL('index.html', location.href).href;
}
