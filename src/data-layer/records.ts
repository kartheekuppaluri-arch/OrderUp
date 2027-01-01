import type {
  ActivityActionType,
  ActivityEntityType,
  ActivityEntry,
  BlockedReason,
  ClosedDate,
  CrewMember,
  Order,
  OrderPriority,
  OrderStatus,
  Project,
  ProjectRegistration,
  ProjectStatus,
  ProjectTemplate,
  ProjectVenue,
  Station,
  TemplateOrderDef,
  Workspace,
} from '@/types';
import type { KitchenSnapshot } from '@/store/kitchenKeeper';
import type { ClubKey, ClubRole, MemberStatus } from '@/store/clubContext';

/** What get_kitchen returns: database rows, exactly as they are stored. */
export interface KitchenRecord {
  club: {
    id: string;
    slug: string;
    name: string;
    description: string;
    holiday_country: string | null;
    holiday_region: string | null;
    closed_dates: ClosedDate[];
    promises_on: boolean;
    created_at: string;
    updated_at: string;
  };
  me: { id: string; role: ClubRole; keys: ClubKey[]; leads: string[] };
  members: Array<{
    id: string;
    user_id: string | null;
    name: string;
    title: string;
    specialty: string;
    skills: string[];
    description: string;
    is_available: boolean;
    unavailability_reason: string | null;
    role: ClubRole;
    status: MemberStatus;
    created_at: string;
  }>;
  keys: Array<{ member_id: string; key: ClubKey }>;
  leads: Array<{ member_id: string; project_id: string }>;
  projects: Array<{
    id: string;
    name: string;
    description: string;
    category: string;
    status: ProjectStatus;
    start_date: string;
    deadline: string;
    location: string | null;
    latitude: number | null;
    longitude: number | null;
    venue: ProjectVenue | null;
    registration: ProjectRegistration | null;
    is_outdoor_event: boolean;
    created_at: string;
    updated_at: string;
  }>;
  orders: Array<{
    id: string;
    number: number;
    title: string;
    description: string;
    project_id: string;
    assignee_id: string | null;
    status: OrderStatus;
    priority: OrderPriority;
    due_date: string | null;
    is_offered: boolean;
    is_blocked: boolean;
    blocked_reason: BlockedReason | null;
    blocked_note: string | null;
    blocked_at: string | null;
    created_by: string | null;
    station_id: string | null;
    needs_check: boolean;
    at_pass: boolean;
    excused: boolean;
    promise: string | null;
    created_at: string;
    updated_at: string;
  }>;
  stations: Station[];
  checks: Array<{ id: string; order_id: string; text: string; done: boolean }>;
  links: Array<{ id: string; order_id: string; waits_for: string }>;
  templates: Array<{
    id: string;
    name: string;
    description: string;
    category: string;
    is_starter: boolean;
    orders: TemplateOrderDef[];
    created_at: string;
    updated_at: string;
  }>;
  notices: Array<{
    id: number;
    kind: string;
    actor_id: string | null;
    order_id: string | null;
    project_id: string | null;
    about_id: string | null;
    expense_id: string | null;
    created_at: string;
  }>;
  activity: Array<{
    id: number;
    actor_id: string | null;
    action: string;
    entity_type: string;
    entity_id: string;
    summary: string;
    created_at: string;
  }>;
}

/** Shown for people who joined by themselves and have no title yet. Stored as an empty title. */
const NO_TITLE = 'Crew member';

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
  return groups;
}

export function toSnapshot(record: KitchenRecord, selectedProjectId: string): KitchenSnapshot {
  const { club } = record;
  const names = new Map(record.members.map((member) => [member.id, member.name]));
  const checks = groupBy(record.checks, (check) => check.order_id);
  const links = groupBy(record.links, (link) => link.order_id);
  return {
    workspace: {
      id: club.id,
      name: club.name,
      description: club.description,
      holidayCountry: club.holiday_country ?? undefined,
      holidayRegion: club.holiday_region ?? undefined,
      closedDates: club.closed_dates,
      stations: record.stations,
      promisesOn: club.promises_on,
      createdAt: club.created_at,
      updatedAt: club.updated_at,
    },
    crew: record.members
      .filter((member) => member.status === 'active')
      .map((member): CrewMember => ({
        id: member.id,
        name: member.name,
        role: member.title || NO_TITLE,
        specialty: member.specialty,
        skills: member.skills,
        description: member.description,
        isAvailable: member.is_available,
        unavailabilityReason: member.unavailability_reason ?? undefined,
        createdAt: member.created_at,
      })),
    projects: record.projects.map((project): Project => ({
      id: project.id,
      name: project.name,
      description: project.description,
      category: project.category,
      status: project.status,
      startDate: project.start_date,
      deadline: project.deadline,
      location: project.location ?? undefined,
      latitude: project.latitude ?? undefined,
      longitude: project.longitude ?? undefined,
      venue: project.venue ?? undefined,
      registration: project.registration ?? undefined,
      isOutdoorEvent: project.is_outdoor_event,
      createdAt: project.created_at,
      updatedAt: project.updated_at,
    })),
    orders: record.orders.map((order): Order => ({
      id: order.id,
      ticketNumber: `ORD-${order.number}`,
      title: order.title,
      description: order.description,
      projectId: order.project_id,
      assigneeId: order.assignee_id,
      status: order.status,
      priority: order.priority,
      dueDate: order.due_date,
      isOffered: order.is_offered || undefined,
      isBlocked: order.is_blocked,
      blockedReason: order.blocked_reason ?? undefined,
      blockedNote: order.blocked_note ?? undefined,
      blockedAt: order.blocked_at ?? undefined,
      createdBy: order.created_by ?? undefined,
      stationId: order.station_id ?? undefined,
      needsCheck: order.needs_check || undefined,
      atPass: order.at_pass || undefined,
      excused: order.excused || undefined,
      promise: order.promise ?? undefined,
      checks: checks.get(order.id)?.map(({ id, text, done }) => ({ id, text, done })),
      waitsFor: links.get(order.id)?.map((link) => ({ id: link.id, orderId: link.waits_for })),
      createdAt: order.created_at,
      updatedAt: order.updated_at,
    })),
    templates: record.templates.map((template): ProjectTemplate => ({
      id: template.id,
      name: template.name,
      description: template.description,
      category: template.category,
      isStarter: template.is_starter,
      orders: template.orders,
      createdAt: template.created_at,
      updatedAt: template.updated_at,
    })),
    activity: record.activity.map((entry): ActivityEntry => ({
      id: String(entry.id),
      actionType: entry.action as ActivityActionType,
      entityType: entry.entity_type as ActivityEntityType,
      entityId: entry.entity_id,
      description: entry.summary,
      actorName: entry.actor_id ? names.get(entry.actor_id) : undefined,
      timestamp: entry.created_at,
    })),
    nextTicketNumber: 1 + Math.max(0, ...record.orders.map((order) => order.number)),
    selectedProjectId:
      selectedProjectId === 'all' || record.projects.some((p) => p.id === selectedProjectId)
        ? selectedProjectId
        : 'all',
    recovery: null,
  };
}

export type Entity = 'club' | 'member' | 'project' | 'order' | 'template' | 'station' | 'check' | 'link';
type Row = Record<string, unknown>;

export interface Change {
  entity: Entity;
  id: string;
  op: 'create' | 'update' | 'remove';
  set?: Row;
  was?: Row;
}

const clubRow = (w: Workspace): Row => ({
  name: w.name,
  description: w.description,
  holiday_country: w.holidayCountry ?? null,
  holiday_region: w.holidayRegion ?? null,
  closed_dates: w.closedDates ?? [],
  promises_on: w.promisesOn ?? false,
});
const stationRow = (s: Station): Row => ({ name: s.name });
const memberRow = (m: CrewMember): Row => ({
  name: m.name,
  title: m.role === NO_TITLE ? '' : m.role,
  specialty: m.specialty,
  skills: m.skills,
  description: m.description,
  is_available: m.isAvailable ?? true,
  unavailability_reason: m.unavailabilityReason ?? null,
});
const projectRow = (p: Project): Row => ({
  name: p.name,
  description: p.description,
  category: p.category,
  status: p.status,
  start_date: p.startDate,
  deadline: p.deadline,
  location: p.location ?? null,
  latitude: p.latitude ?? null,
  longitude: p.longitude ?? null,
  venue: p.venue ?? null,
  registration: p.registration ?? null,
  is_outdoor_event: p.isOutdoorEvent,
});
const orderRow = (o: Order): Row => ({
  title: o.title,
  description: o.description,
  project_id: o.projectId,
  assignee_id: o.assigneeId,
  status: o.status,
  priority: o.priority,
  due_date: o.dueDate,
  // The server decides what is an offer. Only "yes, I take it" is said from here
  is_offered: o.isOffered ?? false,
  is_blocked: o.isBlocked ?? false,
  blocked_reason: o.blockedReason ?? null,
  blocked_note: o.blockedNote ?? null,
  station_id: o.stationId ?? null,
  needs_check: o.needsCheck ?? false,
  at_pass: o.atPass ?? false,
  promise: o.promise ?? null,
});
/** Checklist lines and links live inside their order here, and in tables of their own on the server. */
const checksOf = (orders: Order[]) =>
  orders.flatMap((o) => (o.checks ?? []).map((check) => ({ ...check, order: o.id })));
const waitsOf = (orders: Order[]) =>
  orders.flatMap((o) => (o.waitsFor ?? []).map((wait) => ({ ...wait, order: o.id })));
const checkRow = (c: ReturnType<typeof checksOf>[number]): Row => ({ order_id: c.order, text: c.text, done: c.done });
const waitRow = (w: ReturnType<typeof waitsOf>[number]): Row => ({ order_id: w.order, waits_for: w.orderId });
const templateRow = (t: ProjectTemplate): Row => ({
  name: t.name,
  description: t.description,
  category: t.category,
  orders: t.orders,
});

function update(entity: Entity, id: string, before: Row, after: Row): Change[] {
  const changed = Object.keys(after).filter(
    (column) => JSON.stringify(before[column]) !== JSON.stringify(after[column]),
  );
  if (changed.length === 0) return [];
  const pick = (row: Row) => Object.fromEntries(changed.map((column) => [column, row[column]]));
  return [{ entity, id, op: 'update', set: pick(after), was: pick(before) }];
}

function compare<T extends { id: string }>(
  entity: Entity,
  before: T[],
  after: T[],
  row: (item: T) => Row,
): { kept: Change[]; removed: Change[] } {
  const known = new Map(before.map((item) => [item.id, item]));
  const kept = after.flatMap((item): Change[] => {
    const old = known.get(item.id);
    if (old === item) return [];
    if (old) return update(entity, item.id, row(old), row(item));
    const set = Object.fromEntries(Object.entries(row(item)).filter(([, value]) => value !== null));
    return [{ entity, id: item.id, op: 'create', set }];
  });
  const now = new Set(after.map((item) => item.id));
  const removed = before
    .filter((item) => !now.has(item.id))
    .map((item): Change => ({ entity, id: item.id, op: 'remove' }));
  return { kept, removed };
}

/** What someone did between two looks at the kitchen, as changes the server can check one by one. */
export function changesBetween(before: KitchenSnapshot, after: KitchenSnapshot): Change[] {
  const members = compare('member', before.crew, after.crew, memberRow);
  const projects = compare('project', before.projects, after.projects, projectRow);
  const orders = compare('order', before.orders, after.orders, orderRow);
  // What belonged to a deleted order went with it
  const left = new Set(after.orders.map((order) => order.id));
  const stillThere = before.orders.filter((order) => left.has(order.id));
  const stations = compare('station', before.workspace.stations ?? [], after.workspace.stations ?? [], stationRow);
  const checks = compare('check', checksOf(stillThere), checksOf(after.orders), checkRow);
  const waits = compare('link', waitsOf(stillThere), waitsOf(after.orders), waitRow);
  const templates = compare('template', before.templates, after.templates, templateRow);

  // The server hands back the work of someone who leaves, and removes the orders of a deleted
  // project, by its own rules. Saying it twice could only go wrong.
  const gone = new Set([...members.removed, ...projects.removed].map((change) => change.id));
  const orderBefore = new Map(before.orders.map((order) => [order.id, order]));
  const orderChanges = [...orders.kept, ...orders.removed].filter((change) => {
    const old = orderBefore.get(change.id);
    if (!old) return true;
    if (change.op === 'remove') return !gone.has(old.projectId);
    return !(old.assigneeId && gone.has(old.assigneeId) && change.set && 'assignee_id' in change.set);
  });

  return [
    ...(before.workspace === after.workspace
      ? []
      : update('club', after.workspace.id, clubRow(before.workspace), clubRow(after.workspace))),
    ...stations.kept,
    ...members.kept,
    ...projects.kept,
    ...orderChanges,
    ...[checks, waits].flatMap((list) => [...list.removed, ...list.kept]),
    ...templates.kept,
    ...templates.removed,
    ...projects.removed,
    ...members.removed,
    ...stations.removed,
  ];
}
