/** Shared clubs need a Supabase project. Without one the demo and the landing page still work. */
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? '';
/** Public by design: what each person may see and do is decided in the database. */
export const SUPABASE_PUBLISHABLE_KEY: string = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '';

export const sharedKitchensOn = Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);
