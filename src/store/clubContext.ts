import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand/vanilla';
import type { Clash } from '@/data-layer/errors';
import type { Order } from '@/types';

export type ClubRole = 'owner' | 'admin' | 'member';
export type MemberStatus = 'active' | 'pending' | 'suspended' | 'left';
export type ClubKey = 'till' | 'sponsors' | 'guest_list';

export interface ClubPerson {
  id: string;
  name: string;
  title: string;
  role: ClubRole;
  status: MemberStatus;
  hasAccount: boolean;
  keys: ClubKey[];
  leads: string[];
}

/** Something one person should know. It points at records, and their contents are looked up here. */
export interface Notice {
  id: number;
  kind: string;
  actorId: string | null;
  orderId: string | null;
  projectId: string | null;
  aboutId: string | null;
  expenseId: string | null;
  at: string;
}

/** What a shared club knows beyond its kitchen: who is here, and how the connection is doing. */
export interface ClubRoom {
  id: string;
  slug: string;
  me: ClubPerson;
  people: ClubPerson[];
  /** What this person has not put away yet, newest first. */
  notices: Notice[];
  putAway: (ids: number[]) => void;
  /** Changes made here that the club does not have yet. */
  unsent: number;
  link: 'ok' | 'offline' | 'signed-out' | 'gone';
  clashes: Clash[] | null;
  /** When the club was last read, in milliseconds. */
  readAt: number;
  /** Others' changes arrive by themselves. When false, the club is looked at every half minute. */
  live: boolean;
  refresh: () => Promise<void>;
  /** Tries again at once instead of waiting for the next try. */
  retry: () => void;
  settle: (keep: 'mine' | 'theirs') => void;
}

/** The club around the screens below, or null in the demo. */
export const ClubContext = createContext<StoreApi<ClubRoom> | null>(null);

export function useClub(): ClubRoom | null {
  const room = useContext(ClubContext);
  return useStore(room ?? NO_CLUB, (state) => state as ClubRoom | null);
}
const NO_CLUB = {
  getState: () => null,
  getInitialState: () => null,
  subscribe: () => () => {},
} as unknown as StoreApi<ClubRoom | null>;

/** Mirrors the rules in the database, so nobody is offered something that would be refused. */
export interface KitchenRights {
  /** The reader's own crew id. Null in the demo, where everyone may do everything. */
  me: string | null;
  organiser: boolean;
  runs: (projectId: string) => boolean;
  runsSomething: boolean;
  /** Move it, edit its text, 86 it. */
  work: (order: Order) => boolean;
  /** Change its deadline or priority. */
  plan: (order: Order) => boolean;
}

const EVERYTHING: KitchenRights = {
  me: null,
  organiser: true,
  runs: () => true,
  runsSomething: true,
  work: () => true,
  plan: () => true,
};

export function rightsOf(me: ClubPerson): KitchenRights {
  const organiser = me.role !== 'member';
  const runs = (projectId: string) => organiser || me.leads.includes(projectId);
  const plan = (order: Order) => runs(order.projectId) || order.createdBy === me.id;
  return {
    me: me.id,
    organiser,
    runs,
    runsSomething: organiser || me.leads.length > 0,
    plan,
    work: (order) => plan(order) || order.assigneeId === me.id,
  };
}

export function useRights(): KitchenRights {
  const club = useClub();
  return club ? rightsOf(club.me) : EVERYTHING;
}
