import { createClient } from '@supabase/supabase-js';
import { logoutReceipt } from './authIntent.js';

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
export const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export let supabase;

export function newClient(tx) {
  if (supabaseUrl !== 'https://aiovnjaitjtxnyumkohd.supabase.co' || !supabaseAnonKey)
    throw Error('Staging required');
  const client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      storageKey: 'intent-' + tx.id, persistSession: false, autoRefreshToken: false,
      detectSessionInUrl: false, flowType: 'pkce',
    },
    global: {
      fetch: async (input, init) => {
        const req = new Request(input, init);
        const logout = tx.logout;
        if (logout && req.url !== supabaseUrl + '/auth/v1/logout?scope=local')
          throw Error('Locked');
        if (!logout && !tx.live()) throw Error('Cancelled');
        const res = await fetch(req, { signal: logout ? AbortSignal.timeout(10000) : tx.abort.signal });
        if (logout) logout.ok = logoutReceipt(req, res, supabaseUrl, logout.token, tx.logout === logout);
        else if (!tx.live()) throw Error('Cancelled');
        return res;
      },
    },
  });
  client.intent = { live: tx.live, abort: tx.abort };
  supabase = client;
  return client;
}

export function detach(client) {
  if (client === supabase) supabase = undefined;
  client?.realtime.disconnect();
}
