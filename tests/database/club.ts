import { expect } from 'vitest';
import type { PostgrestError } from '@supabase/supabase-js';
import { person, type Person } from '../localSupabase';

export interface Change {
  entity: string;
  id: string;
  op: 'create' | 'update' | 'remove';
  set?: Record<string, unknown>;
  was?: Record<string, unknown>;
}

interface Row {
  id: string;
  [column: string]: unknown;
}
export interface Kitchen {
  club: Row;
  me: { id: string; role: string; keys: string[]; leads: string[] };
  members: Row[];
  projects: Row[];
  orders: Row[];
  templates: Row[];
  stations: Row[];
  checks: Row[];
  links: Row[];
  notices: Array<Row & { kind: string; actor_id: string | null; order_id: string | null }>;
  activity: Array<Row & { summary: string; action: string; actor_id: string | null }>;
}

export async function ok<T>(
  reply: PromiseLike<{ data: T; error: PostgrestError | null }>,
): Promise<NonNullable<T>> {
  const { data, error } = await reply;
  expect(error).toBeNull();
  return data as NonNullable<T>;
}

export async function refused(reply: PromiseLike<{ error: PostgrestError | null }>, code?: string) {
  const { error } = await reply;
  expect(error).not.toBeNull();
  if (code) expect(error!.code).toBe(code);
  return error!;
}

export async function startClub(owner: Person) {
  const slug = `club-${crypto.randomUUID().slice(0, 8)}`;
  const { id } = (await ok(
    owner.db.rpc('create_club', { p_name: 'Robotics Club', p_slug: slug, p_your_name: 'Olivia Owner' }),
  )) as { id: string };
  return { id, slug };
}

export const change = (who: Person, club: string, changes: Change[], request = crypto.randomUUID()) =>
  who.db.rpc('apply_changes', { p_club: club, p_request: request, p_changes: changes });
export const look = (who: Person, slug: string) =>
  ok(who.db.rpc('get_kitchen', { p_slug: slug })) as Promise<Kitchen>;

export async function invite(by: Person, club: string, options: Record<string, unknown> = {}) {
  return (await ok(by.db.rpc('create_invitation', { p_club: club, ...options }))) as {
    id: string;
    token: string;
  };
}

export async function join(name: string, by: Person, club: { id: string; slug: string }, options = {}) {
  const who = await person(name);
  const { token } = await invite(by, club.id, options);
  await ok(who.db.rpc('accept_invitation', { p_token: token, p_name: name }));
  const { me } = await look(who, club.slug);
  return { ...who, member: me.id };
}

export const project = (name = 'HackNight'): Change => ({
  entity: 'project',
  id: crypto.randomUUID(),
  op: 'create',
  set: { name, start_date: '2027-02-01', deadline: '2027-02-10', description: '', category: 'Event' },
});
export const order = (projectId: string, set: Record<string, unknown> = {}): Change => ({
  entity: 'order',
  id: crypto.randomUUID(),
  op: 'create',
  set: { title: 'Book the hall', project_id: projectId, ...set },
});
