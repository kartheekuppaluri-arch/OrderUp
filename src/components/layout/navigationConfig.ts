import {
  LayoutDashboard,
  ChefHat,
  Users,
  Flame,
  MessageSquareText,
  Settings,
  type LucideIcon,
} from 'lucide-react';

export interface AppNavItem {
  id: string;
  label: string;
  path: string;
  description: string;
  icon: LucideIcon;
  end?: boolean;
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
