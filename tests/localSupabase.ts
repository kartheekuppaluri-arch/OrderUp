import { execSync } from 'node:child_process';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface LocalSupabase {
  API_URL: string;
  DB_URL: string;
  PUBLISHABLE_KEY: string;
  SECRET_KEY: string;
  MAILPIT_URL: string;
}

let known: LocalSupabase | null = null;

/** Addresses and keys of the local copy only. They are the same on every computer, so not secret. */
export function localSupabase(): LocalSupabase {
  if (!known) {
    // Asking takes seconds, so whoever starts the tests asks once and passes the answer on
    const text = process.env.LOCAL_SUPABASE ?? execSync('npx supabase status -o json', { stdio: ['ignore', 'pipe', 'ignore'] }).toString();
    known = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as LocalSupabase;
    if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(known.API_URL)) {
      throw new Error('These tests create and delete people. They only run against a local Supabase.');
    }
  }
  return known;
}

const quiet = { auth: { persistSession: false, autoRefreshToken: false } };
export const visitor = () =>
  createClient(localSupabase().API_URL, localSupabase().PUBLISHABLE_KEY, quiet);
export const operator = () => createClient(localSupabase().API_URL, localSupabase().SECRET_KEY, quiet);

export interface Person {
  id: string;
  email: string;
  db: SupabaseClient;
}

/** Someone with a confirmed account, signed in through the real login service. */
export async function person(name: string): Promise<Person> {
  const email = `${name.toLowerCase()}-${crypto.randomUUID().slice(0, 8)}@example.test`;
  const password = crypto.randomUUID();
  const made = await operator().auth.admin.createUser({ email, password, email_confirm: true });
  if (made.error) throw made.error;
  const db = visitor();
  const signedIn = await db.auth.signInWithPassword({ email, password });
  if (signedIn.error) throw signedIn.error;
  return { id: made.data.user.id, email, db };
}
