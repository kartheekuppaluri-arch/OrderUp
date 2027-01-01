import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config';
import { ClubError } from './errors';
import { supabase } from './supabase';

export interface Account {
  id: string;
  email: string;
}

export interface SignInWays {
  google: boolean;
  email: boolean;
}

/** Asked of the server, so switching Google on there is enough to make the button appear. */
export async function signInWays(): Promise<SignInWays> {
  const reply = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
  });
  if (!reply.ok) throw new ClubError('offline', 'Sign-in could not be reached.');
  const { external } = (await reply.json()) as { external: Partial<SignInWays> };
  return { google: Boolean(external.google), email: Boolean(external.email) };
}

/** Calls back at once with who is signed in, and again whenever that changes, in any tab. */
export function watchAccount(tell: (account: Account | null) => void): () => void {
  const { data } = supabase().auth.onAuthStateChange((_event, session) => {
    tell(session ? { id: session.user.id, email: session.user.email ?? '' } : null);
  });
  return () => data.subscription.unsubscribe();
}

function check(error: { message: string; status?: number; code?: string } | null): void {
  if (!error) return;
  if (!error.status || error.status >= 500) {
    throw new ClubError('offline', 'Sign-in could not be reached. Check your connection.');
  }
  if (error.status === 429) {
    throw new ClubError('refused', 'Too many tries in a short time. Wait a minute, then try again.');
  }
  if (error.code === 'otp_expired' || error.status === 403) {
    throw new ClubError('refused', 'That link or code has expired or was already used. Ask for a new one.');
  }
  if (error.code === 'email_address_invalid' || error.code === 'validation_failed') {
    throw new ClubError('refused', 'That email address was not accepted. Check it for typos.');
  }
  throw new ClubError('refused', 'Sign-in did not work. Please try again.');
}

/** Keeps "where to next" inside this site, whatever the address bar says. */
export function safeNext(value: string | null): string {
  if (!value) return '/clubs';
  try {
    const url = new URL(value, window.location.origin);
    return url.origin === window.location.origin ? url.pathname + url.search + url.hash : '/clubs';
  } catch {
    return '/clubs';
  }
}

const confirmUrl = (next: string) =>
  `${window.location.origin}/auth/confirm?next=${encodeURIComponent(next)}`;

export async function sendSignInEmail(email: string, next: string): Promise<void> {
  const { error } = await supabase().auth.signInWithOtp({
    email,
    options: { emailRedirectTo: confirmUrl(next) },
  });
  check(error);
}

export async function signInWithCode(email: string, token: string): Promise<void> {
  check((await supabase().auth.verifyOtp({ email, token, type: 'email' })).error);
}

/** Works on any device, not only the one that asked for the email. */
export async function signInWithLink(tokenHash: string): Promise<void> {
  check((await supabase().auth.verifyOtp({ token_hash: tokenHash, type: 'email' })).error);
}

export async function signInWithGoogle(next: string): Promise<void> {
  const { error } = await supabase().auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: confirmUrl(next) },
  });
  check(error);
}

export async function finishGoogle(code: string): Promise<void> {
  check((await supabase().auth.exchangeCodeForSession(code)).error);
}

/** This device only. Other devices stay signed in. */
export async function signOut(): Promise<void> {
  await supabase().auth.signOut({ scope: 'local' });
}
