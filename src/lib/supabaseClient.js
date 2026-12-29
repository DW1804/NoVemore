import { createClient } from '@supabase/supabase-js';

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
export const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    '⚠️ Thiếu biến môi trường Supabase (`VITE_SUPABASE_URL` hoặc `VITE_SUPABASE_ANON_KEY`). Vui lòng kiểm tra file `.env`.'
  );
}

// Capture only callback presence before the SDK consumes the fragment.
export const oauthReturn = typeof window !== 'undefined' &&
  /(?:^#|&)access_token=[^&]+/.test(window.location?.hash || '');

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-anon-key'
);
