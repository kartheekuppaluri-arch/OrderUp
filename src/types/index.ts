// Landing page preview types (kept distinct from core app models)
export type DemoOrderStatus = 'todo' | 'in_progress' | 'served';
export type DemoOrderPriority = 'urgent' | 'high' | 'normal';

export interface DemoOrder {
  id: string;
  ticketCode: string;
  title: string;
  project: string;
  status: DemoOrderStatus;
  priority: DemoOrderPriority;
  assignee: {
    name: string;
    initials: string;
    role: string;
  };
  deadline: string;
  /** Why it is 86'd, while it is. */
  blockedReason?: string;
}

export interface WorkspaceInfo {
  id: string;
  name: string;
  tagline: string;
  memberCount: number;
  activeProjectsCount: number;
}

// ==========================================
// Core Product Domain Models
// ==========================================

export type ProjectStatus = 'planning' | 'active' | 'completed' | 'archived';

export type OrderStatus = 'todo' | 'in-progress' | 'served';

export type OrderPriority = 'low' | 'medium' | 'high' | 'urgent';

export type BlockedReason =
  | 'Waiting for approval'
  | 'Missing resources'
  | 'Venue not confirmed'
  | 'Dependent task unfinished'
  | 'Waiting for external response'
  | 'Other';

export type WorkloadStatus = 'IDLE' | 'AVAILABLE' | 'BALANCED' | 'HEAVY' | 'OVERLOADED';

export type OrderSortOption =
  | 'deadline-asc'
  | 'priority-desc'
  | 'created-desc'
  | 'updated-desc';

export type ClosedDateKind = 'college-holiday' | 'exams' | 'other';

/** Days the club itself cannot work, added by hand. A single day has the same start and end. */
export interface ClosedDate {
  id: string;
  label: string;
  kind: ClosedDateKind;
  startDate: string;
  endDate: string;
}

export interface Workspace {
  id: string;
  name: string;
  description: string;
  /** ISO 3166 code used for public holidays. India when not set. */
  holidayCountry?: string;
  /** ISO 3166-2 code of a state in that country, like IN-TN. Unset means the whole country. */
  holidayRegion?: string;
  closedDates?: ClosedDate[];
  /** Teams within a club, such as Stage or Food. Only in a shared club. */
  stations?: Station[];
  /** Whether people may promise something in case their order burns. Off unless switched on. */
  promisesOn?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Station {
  id: string;
  name: string;
}

/** A place picked from OpenStreetMap. Its coordinates live on the project, where weather reads them. */
export interface ProjectVenue {
  name: string;
  address: string;
  osmType?: 'node' | 'way' | 'relation';
  osmId?: number;
}

export interface ProjectRegistration {
  url: string;
  instructions?: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  category: string;
  status: ProjectStatus;
  startDate: string;
  deadline: string;
  location?: string;
  latitude?: number;
  longitude?: number;
  venue?: ProjectVenue;
  registration?: ProjectRegistration;
  isOutdoorEvent: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OrderCheck {
  id: string;
  text: string;
  done: boolean;
}

/** One order that has to be served before this one can go on. */
export interface OrderWait {
  id: string;
  orderId: string;
}

export interface Order {
  id: string;
  ticketNumber: string;
  title: string;
  description: string;
  projectId: string;
  assigneeId: string | null;
  status: OrderStatus;
  priority: OrderPriority;
  dueDate: string | null;
  isBlocked?: boolean;
  blockedReason?: BlockedReason;
  blockedNote?: string;
  blockedAt?: string;
  /** Given to someone who has not said yes yet. Only in a shared club. */
  isOffered?: boolean;
  /** The crew member who wrote it. Only known in a shared club. */
  createdBy?: string;
  // The rest is for running an event together, and only in a shared club
  stationId?: string;
  /** Finished is not enough: someone who runs the event looks at it on The Pass first. */
  needsCheck?: boolean;
  atPass?: boolean;
  /** 86'd before its deadline, so it is held up rather than burnt. The server decides this. */
  excused?: boolean;
  /** What its chef says they will do if it burns. Theirs to make and to drop. */
  promise?: string;
  checks?: OrderCheck[];
  waitsFor?: OrderWait[];
  createdAt: string;
  updatedAt: string;
}

export interface CrewMember {
  id: string;
  name: string;
  role: string;
  specialty: string;
  skills: string[];
  description: string;
  avatar?: string;
  isAvailable?: boolean;
  unavailabilityReason?: string;
  createdAt: string;
}

export interface TemplateOrderDef {
  id: string;
  title: string;
  description: string;
  priority: OrderPriority;
  relativeDueDays: number;
  suggestedRole?: string;
}

export interface ProjectTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  isStarter: boolean;
  orders: TemplateOrderDef[];
  createdAt: string;
  updatedAt: string;
}

export type ActivityActionType =
  | 'order_created'
  | 'order_edited'
  | 'order_deleted'
  | 'order_moved'
  | 'order_blocked'
  | 'order_unblocked'
  | 'order_assigned'
  | 'order_unassigned'
  | 'priority_changed'
  | 'deadline_changed'
  | 'project_created'
  | 'project_updated'
  | 'project_deleted'
  | 'crew_added'
  | 'crew_updated'
  | 'crew_removed'
  | 'crew_availability_changed'
  | 'template_applied'
  | 'workspace_updated';

export type ActivityEntityType = 'order' | 'project' | 'crew' | 'workspace';

export interface ActivityEntry {
  id: string;
  actionType: ActivityActionType;
  entityType: ActivityEntityType;
  entityId: string;
  description: string;
  /** Who did it. Only known in a shared club. */
  actorName?: string;
  timestamp: string;
}

export interface OrderFiltersState {
  search: string;
  projectId: string; // 'all' or project id
  assigneeId: string; // 'all', 'unassigned', or crew id
  priority: OrderPriority | 'all';
  status: OrderStatus | 'all';
  overdueOnly: boolean;
  /** A team, in clubs that have them. */
  stationId?: string;
  sortBy: OrderSortOption;
}

export interface ChefWorkload {
  memberId: string;
  todoCount: number;
  inProgressCount: number;
  servedCount: number;
  overdueCount: number;
  activeCount: number;
  urgentHighCount: number;
  visualSegments: number; // capped at 5
  status: WorkloadStatus;
}

export interface ChefRecommendation {
  member: CrewMember;
  workload: ChefWorkload;
  score: number;
  reasons: string[];
}

export interface OverviewMetrics {
  totalOrders: number;
  pendingOrders: number;
  inProgressOrders: number;
  servedOrders: number;
  overdueOrders: number;
  activeProjects: number;
  completionPercentage: number;
}

export interface ProjectSummary {
  project: Project;
  totalOrders: number;
  servedOrders: number;
  overdueOrders: number;
  completionPercentage: number;
}
