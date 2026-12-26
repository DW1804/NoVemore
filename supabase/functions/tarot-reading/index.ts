import { createClient } from 'npm:@supabase/supabase-js@2.120.1';
import { createHandler } from './handler.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve(createHandler({
  env: name => Deno.env.get(name),
  getUser: async jwt => {
    const { data, error } = await db.auth.getUser(jwt);
    return error ? null : data.user?.id;
  },
  rpc: async (name, args) => await db.rpc(name, args).retry(false),
  fetch,
}));
