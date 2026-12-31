import { z } from 'zod';
import { toGoogleEvent, type CalendarItem, type GoogleEventPayload } from '@/utils/calendarEvents';
import { fetchWithTimeout } from '@/utils/http';

/**
 * One-way sending to Google Calendar, straight from the browser with Google's token sign-in.
 * That flow has no client secret. The access token is kept in this module's memory only: never in
 * LocalStorage, never in the store, never in an export. It lasts about an hour and a reload drops it.
 * Staying connected longer, or syncing in the background, needs a server to hold refresh tokens.
 */
const SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const API = 'https://www.googleapis.com/calendar/v3';

/** The narrowest pair that covers "pick one of my calendars" and "manage the events we put there". */
export const CALENDAR_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events.owned',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
] as const;

export type CalendarErrorCode =
  | 'not_configured'
  | 'script_blocked'
  | 'cancelled'
  | 'permission_missing'
  | 'expired'
  | 'refused'
  | 'busy'
  | 'network';

export class CalendarError extends Error {
  constructor(readonly code: CalendarErrorCode) {
    super(code);
    this.name = 'CalendarError';
  }
}

export interface OwnedCalendar {
  id: string;
  name: string;
  primary: boolean;
}

export interface SendSummary {
  created: number;
  updated: number;
  unchanged: number;
  removed: number;
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number | string;
  error?: string;
}
interface GoogleOauth {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    callback: (response: TokenResponse) => void;
    error_callback: (error: { type?: string }) => void;
  }): { requestAccessToken(): void };
  hasGrantedAllScopes(response: TokenResponse, first: string, ...rest: string[]): boolean;
  revoke(token: string, done?: () => void): void;
}

let token: { value: string; expiresAt: number } | null = null;
let scriptLoading: Promise<void> | null = null;

const oauth = () =>
  (window as { google?: { accounts?: { oauth2?: GoogleOauth } } }).google?.accounts?.oauth2;

/** A client ID is public by design. Anything else in that setting (such as a secret) is refused. */
export function getGoogleClientId(
  value: unknown = import.meta.env.VITE_GOOGLE_CLIENT_ID,
): string | null {
  const text = typeof value === 'string' ? value.trim() : '';
  return /^[\w-]+\.apps\.googleusercontent\.com$/.test(text) ? text : null;
}

/** Loaded only when a connect button is on screen, so nobody else contacts Google. */
export function loadGoogleSignIn(): Promise<void> {
  if (oauth()) return Promise.resolve();
  scriptLoading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      scriptLoading = null;
      reject(new CalendarError('script_blocked'));
    };
    document.head.appendChild(script);
  });
  return scriptLoading;
}

export async function signInToGoogle(clientId: string | null = getGoogleClientId()): Promise<void> {
  if (!clientId) throw new CalendarError('not_configured');
  await loadGoogleSignIn();
  const api = oauth();
  if (!api) throw new CalendarError('script_blocked');

  const response = await new Promise<TokenResponse>((resolve, reject) => {
    api
      .initTokenClient({
        client_id: clientId,
        scope: CALENDAR_SCOPES.join(' '),
        callback: resolve,
        error_callback: (error) =>
          reject(new CalendarError(error.type === 'popup_failed_to_open' ? 'script_blocked' : 'cancelled')),
      })
      .requestAccessToken();
  });
  if (response.error || !response.access_token) throw new CalendarError('cancelled');
  // Google lets people untick single permissions
  if (!api.hasGrantedAllScopes(response, ...CALENDAR_SCOPES)) {
    api.revoke(response.access_token);
    throw new CalendarError('permission_missing');
  }
  const lifetime = Number(response.expires_in) || 3600;
  token = { value: response.access_token, expiresAt: Date.now() + (lifetime - 60) * 1000 };
}

/** Withdraws ORDER UP's permission at Google as well as forgetting the token here. */
export function disconnectGoogle(): void {
  if (token) oauth()?.revoke(token.value);
  token = null;
}

async function call(path: string, init: RequestInit = {}): Promise<Response> {
  if (!token || Date.now() >= token.expiresAt) {
    token = null;
    throw new CalendarError('expired');
  }
  let response: Response;
  try {
    response = await fetchWithTimeout(`${API}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token.value}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
  } catch {
    throw new CalendarError('network');
  }
  if (response.status === 401) {
    token = null;
    throw new CalendarError('expired');
  }
  return response;
}

async function fail(response: Response): Promise<never> {
  const text = await response.text().catch(() => '');
  if (response.status === 429 || /rateLimitExceeded|quotaExceeded/i.test(text)) {
    throw new CalendarError('busy');
  }
  throw new CalendarError(response.status >= 500 ? 'network' : 'refused');
}

const calendarListSchema = z.object({
  items: z
    .array(z.object({ id: z.string(), summary: z.string().default(''), primary: z.boolean().optional() }))
    .default([]),
});

export async function listOwnedCalendars(): Promise<OwnedCalendar[]> {
  const response = await call('/users/me/calendarList?minAccessRole=owner&maxResults=250');
  if (!response.ok) return fail(response);
  return calendarListSchema
    .parse(await response.json())
    .items.map(({ id, summary, primary }) => ({ id, name: summary || id, primary: Boolean(primary) }))
    .sort((a, b) => Number(b.primary) - Number(a.primary));
}

const eventListSchema = z.object({
  nextPageToken: z.string().optional(),
  items: z
    .array(
      z.object({
        id: z.string(),
        summary: z.string().default(''),
        description: z.string().default(''),
        location: z.string().default(''),
        start: z.object({ date: z.string().optional() }).default({}),
        end: z.object({ date: z.string().optional() }).default({}),
      }),
    )
    .default([]),
});
type StoredEvent = z.infer<typeof eventListSchema>['items'][number];

const isSame = (stored: StoredEvent, wanted: GoogleEventPayload) =>
  stored.summary === wanted.summary &&
  stored.description === wanted.description &&
  stored.location === wanted.location &&
  stored.start.date === wanted.start.date &&
  stored.end.date === wanted.end.date;

/** Finds what ORDER UP put there before by its hidden project tag, so nothing else is ever touched. */
async function listSentEvents(calendarPath: string, projectId: string): Promise<StoredEvent[]> {
  const found: StoredEvent[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      privateExtendedProperty: `orderupProject=${projectId}`,
      maxResults: '250',
      ...(pageToken ? { pageToken } : {}),
    });
    const response = await call(`${calendarPath}?${params}`);
    if (!response.ok) return fail(response);
    const page = eventListSchema.parse(await response.json());
    found.push(...page.items);
    pageToken = page.nextPageToken;
  } while (pageToken);
  return found;
}

/**
 * Makes the calendar match the given items: adds, updates and removes only ORDER UP's own events.
 * Event ids are fixed, so a retry after a failure carries on without making duplicates.
 */
export async function sendToGoogleCalendar(
  calendarId: string,
  projectId: string,
  items: CalendarItem[],
): Promise<SendSummary> {
  const path = `/calendars/${encodeURIComponent(calendarId)}/events`;
  const sent = new Map((await listSentEvents(path, projectId)).map((event) => [event.id, event]));
  const summary: SendSummary = { created: 0, updated: 0, unchanged: 0, removed: 0 };

  for (const item of items) {
    const payload = toGoogleEvent(item, projectId);
    const stored = sent.get(item.id);
    sent.delete(item.id);
    if (stored && isSame(stored, payload)) {
      summary.unchanged += 1;
      continue;
    }
    // PATCH leaves alone whatever people changed themselves, such as reminders and colours
    const patch = () =>
      call(`${path}/${item.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
    let response = stored
      ? await patch()
      : await call(path, { method: 'POST', body: JSON.stringify(payload) });
    // The id is taken when the same event was deleted earlier: bring it back
    if (!stored && response.status === 409) response = await patch();
    if (!response.ok) return fail(response);
    if (stored) summary.updated += 1;
    else summary.created += 1;
  }

  for (const id of sent.keys()) {
    const response = await call(`${path}/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!response.ok && response.status !== 404 && response.status !== 410) return fail(response);
    summary.removed += 1;
  }
  return summary;
}
