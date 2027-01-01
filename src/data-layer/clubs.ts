import type { ClubKey, ClubRole, MemberStatus } from '@/store/clubContext';
import { createStarterTemplates } from '@/data/starterTemplates';
import type { PersistedKitchenData } from '@/utils/validation';
import { answer } from './errors';
import type { Change, KitchenRecord } from './records';
import { supabase } from './supabase';

export interface ClubSummary {
  id: string;
  slug: string;
  name: string;
  role: ClubRole;
  status: MemberStatus;
}

export interface InvitationPeek {
  state: 'open' | 'used' | 'expired' | 'revoked' | 'unknown';
  club?: string;
  role?: ClubRole;
  /** The name already in the crew this link is for. */
  chef?: string;
  for_one_email?: boolean;
  needs_approval?: boolean;
}

export interface Invitation {
  id: string;
  role: ClubRole;
  email: string | null;
  member_id: string | null;
  needs_approval: boolean;
  max_uses: number;
  uses: number;
  expires_at: string;
}

export interface JoinRequest {
  id: string;
  name: string;
  email: string;
}

export interface ImportCounts {
  projects: number;
  crew: number;
  orders: number;
  templates: number;
  [kind: string]: number;
}

const ask = <T>(name: string, args: Record<string, unknown> = {}) =>
  answer(supabase().rpc(name, args)) as Promise<T>;

export const myClubs = () => ask<ClubSummary[]>('my_clubs');

export const createClub = (club: { name: string; slug: string; yourName: string; description: string }) =>
  ask<{ id: string; slug: string }>('create_club', {
    p_name: club.name,
    p_slug: club.slug,
    p_your_name: club.yourName,
    p_description: club.description,
    p_templates: createStarterTemplates(),
  });

export const loadKitchen = (slug: string) => ask<KitchenRecord>('get_kitchen', { p_slug: slug });

export const applyChanges = (club: string, request: string, changes: Change[]) =>
  ask<void>('apply_changes', { p_club: club, p_request: request, p_changes: changes });

export const readNotices = (club: string, notices: number[]) =>
  ask<void>('read_notices', { p_club: club, p_notices: notices });

// Invitations

export const peekInvitation = (token: string) =>
  ask<InvitationPeek>('peek_invitation', { p_token: token });

export const acceptInvitation = (token: string, name: string) =>
  ask<{ slug: string; status: MemberStatus }>('accept_invitation', { p_token: token, p_name: name });

export const createInvitation = (
  club: string,
  options: { role?: ClubRole; email?: string; memberId?: string; people?: number },
) => {
  const group = (options.people ?? 1) > 1;
  return ask<{ id: string; token: string }>('create_invitation', {
    p_club: club,
    p_role: options.role ?? 'member',
    p_email: options.email || null,
    p_member: options.memberId ?? null,
    p_max_uses: options.people ?? 1,
    p_needs_approval: group,
  });
};

export const openInvitations = async (club: string): Promise<Invitation[]> => {
  const rows = (await answer(
    supabase()
      .from('invitations')
      .select('id, role, email, member_id, needs_approval, max_uses, uses, expires_at')
      .eq('club_id', club)
      .is('revoked_at', null)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false }),
  )) as Invitation[];
  return rows.filter((row) => row.uses < row.max_uses);
};

export const revokeInvitation = (id: string) => ask<void>('revoke_invitation', { p_invitation: id });
export const joinRequests = (club: string) => ask<JoinRequest[]>('join_requests', { p_club: club });
export const decideRequest = (member: string, approve: boolean, as?: string) =>
  ask<void>('decide_request', { p_member: member, p_approve: approve, p_as: as ?? null });

// People. The database checks each of these again: hiding a button is a courtesy, not a lock.

const changeMember = (id: string, set: { role?: ClubRole; status?: MemberStatus }) =>
  answer(supabase().from('members').update(set).eq('id', id).select('id').single());

export const setRole = (member: string, role: ClubRole) => changeMember(member, { role });
export const setStatus = (member: string, status: MemberStatus) => changeMember(member, { status });
export const handOver = (club: string, to: string) =>
  ask<void>('hand_over_club', { p_club: club, p_to: to });

export const giveKey = (club: string, member: string, key: ClubKey) =>
  answer(supabase().from('member_keys').insert({ club_id: club, member_id: member, key }));
export const takeKey = (member: string, key: ClubKey) =>
  answer(supabase().from('member_keys').delete().eq('member_id', member).eq('key', key));
export const addLead = (club: string, member: string, project: string) =>
  answer(
    supabase().from('project_leads').insert({ club_id: club, member_id: member, project_id: project }),
  );
export const removeLead = (member: string, project: string) =>
  answer(supabase().from('project_leads').delete().eq('member_id', member).eq('project_id', project));

// Comments are read per order, when someone opens it

export interface OrderComment {
  id: string;
  author_id: string | null;
  body: string;
  created_at: string;
}

export const orderComments = (order: string) =>
  answer(
    supabase()
      .from('comments')
      .select('id, author_id, body, created_at')
      .eq('order_id', order)
      .is('deleted_at', null)
      .order('created_at'),
  ) as Promise<OrderComment[]>;
/** The id is chosen here, so sending the same comment twice cannot post it twice. */
export const addComment = (club: string, order: string, body: string, id: string) =>
  answer(
    supabase()
      .from('comments')
      .upsert({ id, club_id: club, order_id: order, body }, { onConflict: 'id', ignoreDuplicates: true }),
  );
export const deleteComment = (id: string) =>
  answer(supabase().from('comments').update({ deleted_at: new Date().toISOString() }).eq('id', id));

// Moving in

export const importKitchen = (club: string, importId: string, data: PersistedKitchenData) =>
  ask<ImportCounts>('import_kitchen', { p_club: club, p_import: importId, p_data: data });
export const undoImport = (importId: string) => ask<void>('undo_import', { p_import: importId });
export const latestImport = async (
  club: string,
): Promise<{ id: string; created_at: string; counts: ImportCounts } | null> =>
  (await answer(
    supabase()
      .from('imports')
      .select('id, created_at, counts')
      .eq('club_id', club)
      .is('undone_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  )) as { id: string; created_at: string; counts: ImportCounts } | null;
