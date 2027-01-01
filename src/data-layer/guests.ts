import type { DoorLook, GuestBook, GuestForm, ScanResult, SignUpLook, SignUps, Ticket } from '@/utils/guests';
import { answer, ClubError } from './errors';
import { supabase } from './supabase';

const ask = <T>(name: string, args: Record<string, unknown>) => answer(supabase().rpc(name, args)) as Promise<T>;

// For people without a login
export const lookAtSignUp = (address: string) => ask<SignUpLook>('look_at_sign_up', { p_address: address });
export const signUp = (address: string, secret: string, guest: { name: string; email: string; answers: Record<string, string>; adult: boolean }) =>
  ask<{ state: Ticket['state'] }>('sign_up', {
    p_address: address, p_name: guest.name, p_email: guest.email, p_answers: guest.answers, p_is_adult: guest.adult, p_token: secret,
  });
export const myTicket = (secret: string) => ask<Ticket>('my_ticket', { p_token: secret });
export const cancelTicket = (secret: string) => ask<void>('cancel_ticket', { p_token: secret });

// For the door. `request` stays the same when a scan is sent again
export const lookAtDoor = (pass: string, session: string | null) => ask<DoorLook>('door_look', { p_pass: pass, p_session: session });
export const scanTicket = (pass: string, code: string, request: string, session: string | null) =>
  ask<ScanResult>('door_scan', { p_pass: pass, p_code: code, p_request: request, p_session: session });
export const findAtDoor = (pass: string, text: string, session: string | null) =>
  ask<Array<{ id: string; name: string; number: number; inside: boolean }>>('door_find', { p_pass: pass, p_text: text, p_session: session });
export const admitByHand = (pass: string, guest: string, request: string, session: string | null) =>
  ask<ScanResult>('door_admit', { p_pass: pass, p_guest: guest, p_request: request, p_session: session });
export const undoAtDoor = (pass: string, checkIn: string) => ask<void>('door_undo', { p_pass: pass, p_check_in: checkIn });

// For the club
export const loadSignUps = (club: string) => ask<SignUps>('get_sign_ups', { p_club: club });
export const loadGuests = (project: string) => ask<GuestBook>('get_guests', { p_project: project });
export const makeDoorPass = (project: string, label: string, hours: number) =>
  ask<{ id: string; token: string }>('make_door_pass', { p_project: project, p_label: label, p_hours: hours });
export const endDoorPass = (pass: string) => ask<void>('end_door_pass', { p_pass: pass });
export const removeGuest = (guest: string) => ask<void>('remove_guest', { p_guest: guest });

type FormSet = Partial<Pick<GuestForm, 'is_open' | 'capacity' | 'keeps_waiting_list' | 'closes_at' | 'intro' | 'questions' | 'contact' | 'keep_days'>>;
export const addForm = (club: string, project: string, set: FormSet) =>
  answer(supabase().from('guest_forms').insert({ club_id: club, project_id: project, ...set }));
export async function changeForm(was: GuestForm, set: FormSet): Promise<void> {
  const rows = (await answer(
    supabase().from('guest_forms').update(set).eq('project_id', was.project_id).eq('revision', was.revision).select('project_id'),
  )) as unknown[];
  if (rows.length === 0) throw new ClubError('refused', 'Somebody changed this meanwhile. It now shows their version, so look again.');
}
