import type { Booking, Loan, Service, Session } from '@/utils/service';
import { answer, ClubError } from './errors';
import { supabase } from './supabase';

export const loadService = (club: string) => answer(supabase().rpc('get_service', { p_club: club })) as Promise<Service>;

type Rows = { sessions: Session; bookings: Booking; loans: Loan };
type Table = keyof Rows;

/** The id is chosen before the first try, so sending again after a lost reply adds nothing twice. */
export const add = <T extends Table>(table: T, club: string, id: string, set: Partial<Rows[T]>) =>
  answer(supabase().from(table).upsert({ id, club_id: club, ...set }, { onConflict: 'id', ignoreDuplicates: true }));

/** Only if it is still what the person saw when they began. */
export async function change<T extends Table>(table: T, was: Rows[T], set: Partial<Rows[T]> & { deleted_at?: string }): Promise<void> {
  const rows = (await answer(supabase().from(table).update(set).eq('id', was.id).eq('revision', was.revision).select('id'))) as unknown[];
  if (rows.length === 0) throw new ClubError('refused', 'Somebody changed this meanwhile. It now shows their version, so look again.');
}
export const remove = <T extends Table>(table: T, was: Rows[T]) => change(table, was, { deleted_at: new Date().toISOString() } as Parameters<typeof change<T>>[2]);

/** This session and the rest of its day, later or earlier. */
export const shiftSessions = (from: Session, minutes: number) =>
  answer(supabase().rpc('shift_sessions', { p_session: from.id, p_was: from.starts_at, p_minutes: minutes }));
