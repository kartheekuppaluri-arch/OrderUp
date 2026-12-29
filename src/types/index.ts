export type OrderStatus = 'todo' | 'in_progress' | 'served';

export type OrderPriority = 'urgent' | 'high' | 'normal';

export interface DemoOrder {
  id: string;
  ticketCode: string;
  title: string;
  project: string;
  status: OrderStatus;
  priority: OrderPriority;
  assignee: {
    name: string;
    initials: string;
    role: string;
  };
  deadline: string;
}

export interface WorkspaceInfo {
  id: string;
  name: string;
  tagline: string;
  memberCount: number;
  activeProjectsCount: number;
}

export interface NavItem {
  id: string;
  label: string;
  path: string;
  description: string;
}
