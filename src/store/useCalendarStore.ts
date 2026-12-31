import { create } from 'zustand';
import {
  CalendarError,
  disconnectGoogle,
  listOwnedCalendars,
  sendToGoogleCalendar,
  signInToGoogle,
  type CalendarErrorCode,
  type OwnedCalendar,
  type SendSummary,
} from '@/services/googleCalendarService';
import type { CalendarItem } from '@/utils/calendarEvents';

const ERROR_TEXT: Record<CalendarErrorCode, string> = {
  not_configured: 'Google Calendar has not been set up for this site yet.',
  script_blocked: 'Google sign-in could not open. Allow pop-ups and check any ad blocker, then try again.',
  cancelled: 'Google sign-in was closed before it finished. Nothing was connected.',
  permission_missing: 'ORDER UP needs both calendar permissions. Connect again and leave both ticked.',
  expired: 'Your Google connection ended. Connect again to carry on.',
  refused: 'Google refused that request. Check that you can edit this calendar.',
  busy: 'Google is receiving too many requests. Wait a minute, then send again.',
  network: 'Google Calendar could not be reached. Check your connection, then send again.',
};

export type CalendarStatus = 'disconnected' | 'connecting' | 'connected' | 'sending';

interface CalendarState {
  status: CalendarStatus;
  error: string | null;
  calendars: OwnedCalendar[];
  calendarId: string | null;
  /** When each project was last sent, during this visit only. */
  lastSent: Record<string, { at: string; summary: SendSummary }>;
  connect: () => Promise<boolean>;
  disconnect: () => void;
  chooseCalendar: (calendarId: string) => void;
  send: (projectId: string, items: CalendarItem[]) => Promise<SendSummary | null>;
}

const SIGNED_OUT = { status: 'disconnected' as const, calendars: [], calendarId: null };
const codeOf = (error: unknown): CalendarErrorCode =>
  error instanceof CalendarError ? error.code : 'network';

/** Connection state for this tab. Nothing here is saved, and the access token is never in it. */
export const useCalendarStore = create<CalendarState>((set, get) => ({
  ...SIGNED_OUT,
  error: null,
  lastSent: {},

  connect: async () => {
    if (get().status !== 'disconnected') return false;
    set({ status: 'connecting', error: null });
    try {
      await signInToGoogle();
      const calendars = await listOwnedCalendars();
      set({ status: 'connected', calendars, calendarId: calendars[0]?.id ?? null });
      return true;
    } catch (error) {
      set({ ...SIGNED_OUT, error: ERROR_TEXT[codeOf(error)] });
      return false;
    }
  },

  disconnect: () => {
    disconnectGoogle();
    set({ ...SIGNED_OUT, error: null, lastSent: {} });
  },

  chooseCalendar: (calendarId) => set({ calendarId, error: null, lastSent: {} }),

  send: async (projectId, items) => {
    const { status, calendarId } = get();
    if (status !== 'connected' || !calendarId) return null;
    set({ status: 'sending', error: null });
    try {
      const summary = await sendToGoogleCalendar(calendarId, projectId, items);
      set((state) => ({
        status: 'connected',
        lastSent: { ...state.lastSent, [projectId]: { at: new Date().toISOString(), summary } },
      }));
      return summary;
    } catch (error) {
      const code = codeOf(error);
      set({
        ...(code === 'expired' ? SIGNED_OUT : { status: 'connected' as const }),
        error: ERROR_TEXT[code],
      });
      return null;
    }
  },
}));
