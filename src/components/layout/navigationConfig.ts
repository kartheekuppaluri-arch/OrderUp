import { useMemo } from 'react';
import {
  LayoutDashboard,
  ChefHat,
  Users,
  Flame,
  MessageSquareText,
  Settings,
  KeyRound,
  type LucideIcon,
} from 'lucide-react';

import { useClub } from '@/store/clubContext';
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

/** The pages of the kitchen on screen. A shared club also has people to let in. */
export function useNavItems(): AppNavItem[] {
  const path = useKitchenPath();
  const club = useClub();
  const inClub = club !== null;
  const waiting = club?.notices.length ?? 0;
  return useMemo(
    () =>
      APP_NAV_ITEMS.flatMap((item) => (item.id === 'settings' && inClub ? [PEOPLE, item] : [item])).map(
        (item) => ({
          ...item,
          path: path(item.path),
          waiting: item.id === 'overview' ? waiting : undefined,
        }),
      ),
    [path, inClub, waiting],
  );
}
