import { localSupabase } from '../localSupabase';

/** Runs once, before any test file, so they need not each ask where the local Supabase is. */
export default function setup() {
  process.env.LOCAL_SUPABASE = JSON.stringify(localSupabase());
}
