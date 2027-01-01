import { useMemo } from 'react';
import {
  LayoutDashboard,
  ChefHat,
  Users,
  Flame,
  MessageSquareText,
  Settings,
  KeyRound,
  BookMarked,
  CalendarDays,
  Handshake,
  ReceiptIndianRupee,
  type LucideIcon,
} from 'lucide-react';

import { useClub, useRights } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';
import { useKitchenPath } from './kitchenPath';

export interface AppNavItem {
  id: string;
  label: string;
  path: string;
  description: string;
  icon: LucideIcon;
  end?: boolean;
  /** Things waiting for this person on that page. */
  waiting?: number;
}

export const APP_NAV_ITEMS: AppNavItem[] = [
  {
    id: 'overview',
    label: 'Overview',
    path: '/app',
    description: 'Workspace pulse and active projects',
    icon: LayoutDashboard,
    end: true,
  },
  {
    id: 'kitchen',
    label: 'Kitchen',
    path: '/app/kitchen',
    description: 'Order board, statuses, and deadlines',
    icon: ChefHat,
  },
  {
    id: 'crew',
    label: 'Crew',
    path: '/app/crew',
    description: 'Club members, roles, and workload',
    icon: Users,
  },
  {
    id: 'intelligence',
    label: 'Kitchen Intelligence',
    path: '/app/intelligence',
    description: 'Kitchen Rush readiness & analytics',
    icon: Flame,
  },
  {
    id: 'decoder',
    label: 'Message Decoder',
    path: '/app/decoder',
    description: 'Convert group chats into orders',
    icon: MessageSquareText,
  },
  {
    id: 'settings',
    label: 'Settings',
    path: '/app/settings',
    description: 'Workspace preferences and defaults',
    icon: Settings,
  },
];

const PEOPLE: AppNavItem = {
  id: 'people',
  label: 'People & Access',
  path: '/app/people',
  description: 'Invitations, roles, event leads and keys',
  icon: KeyRound,
};

const EVENTS: AppNavItem = {
  id: 'events',
  label: 'Events',
  path: '/app/events',
  description: 'Every event, its prep sheet and the calendar',
  icon: CalendarDays,
};

const TILL: AppNavItem = {
  id: 'till',
  label: 'The Till',
  path: '/app/till',
  description: 'Expenses, budgets and the ledger',
  icon: ReceiptIndianRupee,
};

const SPONSORS: AppNavItem = {
  id: 'sponsors',
  label: 'Sponsors',
  path: '/app/sponsors',
  description: 'Companies, pledges and promises',
  icon: Handshake,
};

const RECIPES: AppNavItem = {
  id: 'recipes',
  label: 'Recipe Book',
  path: '/app/recipes',
  description: 'Closed events, what they taught, and starting again from them',
  icon: BookMarked,
};

/**
 * A club opens on its line-up, and its events have pages of their own. What the demo calls Kitchen
 * Intelligence is answered there per event, so it is linked from Events instead of listed here.
 */
function clubItems(holdsSponsors: boolean): AppNavItem[] {
  return APP_NAV_ITEMS.flatMap((item) => {
    if (item.id === 'overview') return [{ ...item, label: 'Today', description: 'Your orders, news and the week' }];
    if (item.id === 'kitchen') return [item, EVENTS];
    if (item.id === 'intelligence') return [];
    return item.id === 'settings' ? [TILL, ...(holdsSponsors ? [SPONSORS] : []), RECIPES, PEOPLE, item] : [item];
  });
}

/** The pages of the kitchen on screen. A shared club also has people to let in. */
export function useNavItems(): AppNavItem[] {
  const path = useKitchenPath();
  const club = useClub();
  const inClub = club !== null;
  const rights = useRights();
  const onPass = useKitchenStore(
    (state) => state.orders.filter((order) => order.atPass && rights.runs(order.projectId)).length,
  );
  // Work on The Pass is counted from the board, as it is listed
  const waiting = (club?.notices.filter((notice) => notice.kind !== 'at_pass').length ?? 0) + (onPass > 0 ? 1 : 0);
  return useMemo(
    () =>
      (inClub ? clubItems(club?.me.keys.includes('sponsors') ?? false) : APP_NAV_ITEMS).map(
        (item) => ({
          ...item,
          path: path(item.path),
          waiting: item.id === 'overview' ? waiting : undefined,
        }),
      ),
    [path, inClub, waiting],
  );
}
