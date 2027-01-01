import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import { createStore, type StateCreator, type StoreApi } from 'zustand/vanilla';
import type {
  ActivityActionType,
  ActivityEntityType,
  ActivityEntry,
  BlockedReason,
  ClosedDate,
  CrewMember,
  Order,
  OrderCheck,
  OrderPriority,
  OrderStatus,
  OrderWait,
  Project,
  ProjectRegistration,
  ProjectStatus,
  ProjectTemplate,
  ProjectVenue,
  TemplateOrderDef,
  Workspace,
} from '@/types';
import { createDemoKitchenData } from '@/data/demoWorkspaceData';
import { createStarterTemplates, withStarterTemplates } from '@/data/starterTemplates';
import { addDaysToIsoDate } from '@/utils/dateUtils';
import { clearOrderMoments, markServed, queuePrint } from './orderMoments';
import { clearStoredRecovery } from '@/utils/recovery';
import type { PersistedKitchenData } from '@/utils/validation';
import type { KitchenKeeper, KitchenSnapshot, SaveProblem } from './kitchenKeeper';
import { createLocalKeeper, hydrateKitchenData } from './localKeeper';

function createActivity(
  actionType: ActivityActionType,
  entityType: ActivityEntityType,
  entityId: string,
  description: string,
): ActivityEntry {
  return {
    id: `act-${crypto.randomUUID().slice(0, 8)}`,
    actionType,
    entityType,
    entityId,
    description,
    timestamp: new Date().toISOString(),
  };
}

export { hydrateKitchenData };

export function loadPersistedKitchenData(): PersistedKitchenData {
  return hydrateKitchenData().data;
}

export interface CreateProjectInput {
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
}

export interface CreateOrderInput {
  title: string;
  description: string;
  projectId: string;
  assigneeId: string | null;
  priority: OrderPriority;
  dueDate: string | null;
  stationId?: string;
  needsCheck?: boolean;
}

export interface UpdateOrderInput {
  title?: string;
  description?: string;
  projectId?: string;
  assigneeId?: string | null;
  priority?: OrderPriority;
  dueDate?: string | null;
  status?: OrderStatus;
  isOffered?: boolean;
  /** Empty means no station. */
  stationId?: string;
  needsCheck?: boolean;
  atPass?: boolean;
  /** Empty drops the promise. */
  promise?: string;
  checks?: OrderCheck[];
  waitsFor?: OrderWait[];
}

export interface CreateCrewInput {
  name: string;
  role: string;
  specialty: string;
  skills: string[];
  description: string;
}

export interface ApplyTemplateInput {
  projectName: string;
  description: string;
  category: string;
  startDate: string;
  deadline: string;
  location?: string;
  isOutdoorEvent: boolean;
  orders: Array<{
    title: string;
    description: string;
    priority: OrderPriority;
    dueDate: string | null;
  }>;
}

export interface KitchenState extends KitchenSnapshot {
  /** Set while changes are not reaching storage. They exist only in this tab until it clears. */
  saveProblem: SaveProblem | null;
  /** Takes in changes made elsewhere, such as in another tab. */
  catchUp: () => void;
  /** Tries again to save what is on screen. */
  retrySave: () => void;

  // Workspace
  updateWorkspace: (updates: { name: string; description: string }) => void;
  /** Teams and promises, which only shared clubs have. */
  updateClub: (updates: Pick<Workspace, 'stations' | 'promisesOn'>) => void;
  /** A state belongs to its country, so choosing a country alone clears it. */
  setHolidayPlace: (countryCode: string, regionCode?: string) => void;
  /** Adds the dates, or replaces the entry that has the same id. */
  saveClosedDates: (entries: ClosedDate[]) => void;
  removeClosedDate: (id: string) => void;
  setSelectedProjectId: (projectId: string) => void;
  resetDemoData: () => void;
  importKitchenData: (data: PersistedKitchenData) => void;
  discardRecovery: () => void;

  // Projects
  createProject: (input: CreateProjectInput) => Project;
  updateProject: (projectId: string, updates: Partial<CreateProjectInput>) => void;
  deleteProject: (projectId: string) => void;

  // Orders & 86'd Board
  createOrder: (input: CreateOrderInput) => Order;
  updateOrder: (orderId: string, updates: UpdateOrderInput) => void;
  moveOrder: (orderId: string, status: OrderStatus) => void;
  blockOrder: (orderId: string, reason: BlockedReason, note?: string) => void;
  unblockOrder: (orderId: string) => void;
  deleteOrder: (orderId: string) => void;

  // Crew & Availability
  createCrewMember: (input: CreateCrewInput) => CrewMember;
  updateCrewMember: (memberId: string, updates: Partial<CreateCrewInput>) => void;
  setCrewAvailability: (memberId: string, isAvailable: boolean, reason?: string) => void;
  deleteCrewMember: (memberId: string) => void;

  // Chef's Specials (Templates)
  createTemplate: (input: {
    name: string;
    description: string;
    category: string;
    orders: Omit<TemplateOrderDef, 'id'>[];
  }) => ProjectTemplate;
  createTemplateFromProject: (
    projectId: string,
    name: string,
    description: string,
  ) => ProjectTemplate | null;
  updateTemplate: (
    templateId: string,
    updates: {
      name?: string;
      description?: string;
      category?: string;
      orders?: TemplateOrderDef[];
    },
  ) => void;
  deleteTemplate: (templateId: string) => void;
  applyTemplate: (templateId: string, input: ApplyTemplateInput) => Project | null;
}

const NOT_BLOCKED = {
  isBlocked: false,
  blockedReason: undefined,
  blockedNote: undefined,
  blockedAt: undefined,
} satisfies Partial<Order>;

const STATUS_LABEL: Record<OrderStatus, string> = {
  todo: 'To Do',
  'in-progress': 'In Progress',
  served: 'Served',
};

const buildKitchen = (keeper: KitchenKeeper): StateCreator<KitchenState> => (set, get) => {
  const { data: initialData, recovery: initialRecovery } = keeper.load();
  const save = () => {
    const saveProblem = keeper.save(get());
    if (saveProblem !== get().saveProblem) set({ saveProblem });
  };
  const catchUp = () => {
    const changes = keeper.catchUp(get());
    if (changes) set(changes);
  };
  const actions = kitchenActions(
    set,
    get,
    save,
    keeper.newId,
    keeper.ticketLabel ?? ((next) => `ORD-${next}`),
  );
  // Every change starts from the newest kitchen, whoever changed it last
  for (const [name, action] of Object.entries(actions)) {
    (actions as Record<string, unknown>)[name] = (...args: unknown[]) => {
      catchUp();
      return (action as (...given: unknown[]) => unknown)(...args);
    };
  }
  return {
    workspace: initialData.workspace,
    projects: initialData.projects,
    orders: initialData.orders,
    crew: initialData.crew,
    activity: initialData.activity as ActivityEntry[],
    templates: initialData.templates ?? createStarterTemplates(),
    nextTicketNumber: initialData.nextTicketNumber,
    selectedProjectId: initialData.selectedProjectId,
    recovery: initialRecovery,
    saveProblem: null,
    catchUp,
    retrySave: save,
    ...actions,
  };
};

export function createKitchenStore(keeper: KitchenKeeper): StoreApi<KitchenState> {
  const store = createStore<KitchenState>(buildKitchen(keeper));
  keeper.watch(() => store.getState().catchUp());
  return store;
}

type KitchenActions = Omit<
  KitchenState,
  keyof KitchenSnapshot | 'saveProblem' | 'catchUp' | 'retrySave'
>;

const kitchenActions = (
  set: StoreApi<KitchenState>['setState'],
  get: () => KitchenState,
  save: () => void,
  newId: (prefix: string) => string,
  ticketLabel: (next: number) => string,
): KitchenActions => ({
  updateClub: (updates) => {
    set((state) => ({ workspace: { ...state.workspace, ...updates } }));
    save();
  },

  updateWorkspace: (updates) => {
    const now = new Date().toISOString();
    set((state) => {
      const nextWorkspace: Workspace = {
        ...state.workspace,
        name: updates.name.trim(),
        description: updates.description.trim(),
        updatedAt: now,
      };
      const nextActivity = [
        createActivity(
          'workspace_updated',
          'workspace',
          nextWorkspace.id,
          `Updated workspace details for ${nextWorkspace.name}.`,
        ),
        ...state.activity,
      ].slice(0, 60);
      return { workspace: nextWorkspace, activity: nextActivity };
    });
    save();
  },

  setHolidayPlace: (countryCode, regionCode) => {
    set((state) => ({
      workspace: {
        ...state.workspace,
        holidayCountry: countryCode,
        holidayRegion: regionCode,
        updatedAt: new Date().toISOString(),
      },
    }));
    save();
  },

  saveClosedDates: (entries) => {
    if (entries.length === 0) return;
    set((state) => {
      const replaced = new Set(entries.map((entry) => entry.id));
      const closedDates = [
        ...(state.workspace.closedDates ?? []).filter((entry) => !replaced.has(entry.id)),
        ...entries.map((entry) => ({ ...entry, label: entry.label.trim() })),
      ].sort((a, b) => a.startDate.localeCompare(b.startDate));
      return {
        workspace: { ...state.workspace, closedDates, updatedAt: new Date().toISOString() },
        activity: [
          createActivity(
            'workspace_updated',
            'workspace',
            state.workspace.id,
            `Marked ${entries.map((entry) => entry.label.trim()).join(', ')} as closed.`,
          ),
          ...state.activity,
        ].slice(0, 60),
      };
    });
    save();
  },

  removeClosedDate: (id) => {
    set((state) => ({
      workspace: {
        ...state.workspace,
        closedDates: (state.workspace.closedDates ?? []).filter((entry) => entry.id !== id),
        updatedAt: new Date().toISOString(),
      },
    }));
    save();
  },

  setSelectedProjectId: (projectId) => {
    set({ selectedProjectId: projectId });
    save();
  },

  resetDemoData: () => {
    const fresh = createDemoKitchenData();
    const starters = createStarterTemplates();
    clearOrderMoments();
    set({
      workspace: fresh.workspace,
      projects: fresh.projects,
      orders: fresh.orders,
      crew: fresh.crew,
      activity: fresh.activity as ActivityEntry[],
      templates: starters,
      nextTicketNumber: fresh.nextTicketNumber,
      selectedProjectId: fresh.selectedProjectId,
    });
    save();
  },

  importKitchenData: (data) => {
    // Older backups carry no templates, so they must not erase the ones already here
    const templates = withStarterTemplates(data.templates ?? get().templates);
    clearOrderMoments();
    set({
      workspace: data.workspace,
      projects: data.projects,
      orders: data.orders,
      crew: data.crew,
      activity: data.activity as ActivityEntry[],
      templates,
      nextTicketNumber: data.nextTicketNumber,
      selectedProjectId: data.selectedProjectId,
    });
    save();
  },

  discardRecovery: () => {
    clearStoredRecovery();
    set({ recovery: null });
    save();
  },

  createProject: (input) => {
    const now = new Date().toISOString();
    const project: Project = {
      id: newId('proj'),
      name: input.name.trim(),
      description: input.description.trim(),
      category: input.category.trim(),
      status: input.status,
      startDate: input.startDate,
      deadline: input.deadline,
      location: input.location?.trim() || undefined,
      isOutdoorEvent: input.isOutdoorEvent,
      createdAt: now,
      updatedAt: now,
    };

    set((state) => {
      const nextActivity = [
        createActivity(
          'project_created',
          'project',
          project.id,
          `Created project ${project.name}.`,
        ),
        ...state.activity,
      ].slice(0, 60);
      return {
        projects: [...state.projects, project],
        activity: nextActivity,
      };
    });
    save();
    return project;
  },

  updateProject: (projectId, updates) => {
    const now = new Date().toISOString();
    set((state) => {
      const existing = state.projects.find((p) => p.id === projectId);
      if (!existing) return state;

      // A place pinned on the map keeps its own coordinates; the location text is then just a note
      const keepsPin = Boolean(existing.venue) && !('venue' in updates);
      const locationChanged =
        !keepsPin &&
        'location' in updates &&
        (updates.location ?? '').trim().toLowerCase() !== (existing.location ?? '').toLowerCase();

      const updated: Project = {
        ...existing,
        // Coordinates belong to the old place, so the weather service must look up the new one
        ...(locationChanged ? { latitude: undefined, longitude: undefined } : {}),
        ...updates,
        name: updates.name !== undefined ? updates.name.trim() : existing.name,
        description:
          updates.description !== undefined ? updates.description.trim() : existing.description,
        category: updates.category !== undefined ? updates.category.trim() : existing.category,
        location:
          'location' in updates ? updates.location?.trim() || undefined : existing.location,
        updatedAt: now,
      };

      const nextActivity = [
        createActivity(
          'project_updated',
          'project',
          projectId,
          updates.venue
            ? `Set the venue for ${updated.name}: ${updates.venue.name}.`
            : updates.registration
              ? `Updated registration for ${updated.name}.`
              : `Updated project ${updated.name}.`,
        ),
        ...state.activity,
      ].slice(0, 60);

      return {
        projects: state.projects.map((p) => (p.id === projectId ? updated : p)),
        activity: nextActivity,
      };
    });
    save();
  },

  deleteProject: (projectId) => {
    set((state) => {
      const existing = state.projects.find((p) => p.id === projectId);
      if (!existing) return state;

      const removedOrdersCount = state.orders.filter((o) => o.projectId === projectId).length;
      const nextActivity = [
        createActivity(
          'project_deleted',
          'project',
          projectId,
          `Deleted project ${existing.name}${
            removedOrdersCount > 0 ? ` and ${removedOrdersCount} associated order(s)` : ''
          }.`,
        ),
        ...state.activity,
      ].slice(0, 60);

      return {
        projects: state.projects.filter((p) => p.id !== projectId),
        orders: state.orders.filter((o) => o.projectId !== projectId),
        selectedProjectId: state.selectedProjectId === projectId ? 'all' : state.selectedProjectId,
        activity: nextActivity,
      };
    });
    save();
  },

  createOrder: (input) => {
    const now = new Date().toISOString();
    const stateSnapshot = get();
    const ticketNumber = ticketLabel(stateSnapshot.nextTicketNumber);
    const validProject = stateSnapshot.projects.some((p) => p.id === input.projectId);
    if (!validProject) {
      throw new Error('Cannot create an order without a valid project.');
    }
    const validAssignee =
      input.assigneeId && stateSnapshot.crew.some((c) => c.id === input.assigneeId)
        ? input.assigneeId
        : null;

    const order: Order = {
      id: newId('ord'),
      ticketNumber,
      title: input.title.trim(),
      description: input.description.trim(),
      projectId: input.projectId,
      assigneeId: validAssignee,
      status: 'todo',
      priority: input.priority,
      dueDate: input.dueDate && input.dueDate.trim() !== '' ? input.dueDate : null,
      stationId: input.stationId || undefined,
      needsCheck: input.needsCheck || undefined,
      createdAt: now,
      updatedAt: now,
    };

    const chefName = validAssignee
      ? stateSnapshot.crew.find((c) => c.id === validAssignee)?.name
      : null;

    queuePrint([order.id]);

    set((state) => {
      const nextActivity = [
        createActivity(
          'order_created',
          'order',
          order.id,
          `Created ${order.ticketNumber} (${order.title})${
            chefName ? ` assigned to ${chefName}` : ''
          }.`,
        ),
        ...state.activity,
      ].slice(0, 60);

      return {
        orders: [order, ...state.orders],
        nextTicketNumber: state.nextTicketNumber + 1,
        activity: nextActivity,
      };
    });
    save();
    return order;
  },

  updateOrder: (orderId, updates) => {
    const now = new Date().toISOString();
    const previousStatus = get().orders.find((o) => o.id === orderId)?.status;
    if (updates.status === 'served' && previousStatus && previousStatus !== 'served') {
      markServed(orderId);
    }
    set((state) => {
      const existing = state.orders.find((o) => o.id === orderId);
      if (!existing) return state;

      const nextProjectId =
        updates.projectId && state.projects.some((p) => p.id === updates.projectId)
          ? updates.projectId
          : existing.projectId;

      let nextAssigneeId = existing.assigneeId;
      if (updates.assigneeId !== undefined) {
        nextAssigneeId =
          updates.assigneeId && state.crew.some((c) => c.id === updates.assigneeId)
            ? updates.assigneeId
            : null;
      }

      const nextOrder: Order = {
        ...existing,
        title: updates.title !== undefined ? updates.title.trim() : existing.title,
        description:
          updates.description !== undefined ? updates.description.trim() : existing.description,
        projectId: nextProjectId,
        assigneeId: nextAssigneeId,
        priority: updates.priority ?? existing.priority,
        status: updates.status ?? existing.status,
        isOffered: updates.isOffered ?? existing.isOffered,
        stationId: (updates.stationId ?? existing.stationId) || undefined,
        needsCheck: updates.needsCheck ?? existing.needsCheck,
        promise:
          nextAssigneeId === existing.assigneeId ? (updates.promise ?? existing.promise) || undefined : undefined,
        checks: updates.checks ?? existing.checks,
        waitsFor: updates.waitsFor ?? existing.waitsFor,
        dueDate:
          updates.dueDate !== undefined
            ? updates.dueDate && updates.dueDate.trim() !== ''
              ? updates.dueDate
              : null
            : existing.dueDate,
        // Served means nothing is in its way any more, so reopening it must not revive the blocker.
        // Checked when leaving Served too, for orders served before this rule existed.
        ...(existing.status === 'served' || updates.status === 'served' ? NOT_BLOCKED : {}),
        updatedAt: now,
      };

      // The same rule as in the database: only unfinished work that asks for a second look waits there
      nextOrder.atPass =
        (nextOrder.needsCheck &&
          nextOrder.status === 'in-progress' &&
          (updates.atPass ?? existing.atPass)) ||
        undefined;

      const newActivities: ActivityEntry[] = [];
      if (updates.status && updates.status !== existing.status) {
        newActivities.push(
          createActivity(
            'order_moved',
            'order',
            orderId,
            `Moved ${nextOrder.title} to ${STATUS_LABEL[nextOrder.status]}.`,
          ),
        );
      }
      if (updates.assigneeId !== undefined && nextAssigneeId !== existing.assigneeId) {
        if (nextAssigneeId) {
          const chef = state.crew.find((c) => c.id === nextAssigneeId);
          newActivities.push(
            createActivity(
              'order_assigned',
              'order',
              orderId,
              `${chef?.name ?? 'A chef'} was assigned ${nextOrder.title}.`,
            ),
          );
        } else {
          newActivities.push(
            createActivity(
              'order_unassigned',
              'order',
              orderId,
              `Unassigned ${nextOrder.title}.`,
            ),
          );
        }
      }
      if (updates.priority && updates.priority !== existing.priority) {
        newActivities.push(
          createActivity(
            'priority_changed',
            'order',
            orderId,
            `Changed ${nextOrder.title} priority to ${nextOrder.priority}.`,
          ),
        );
      }
      if (updates.dueDate !== undefined && nextOrder.dueDate !== existing.dueDate) {
        newActivities.push(
          createActivity(
            'deadline_changed',
            'order',
            orderId,
            `Updated deadline for ${nextOrder.title}.`,
          ),
        );
      }
      if (newActivities.length === 0) {
        newActivities.push(
          createActivity('order_edited', 'order', orderId, `Edited ${nextOrder.title}.`),
        );
      }

      return {
        orders: state.orders.map((o) => (o.id === orderId ? nextOrder : o)),
        activity: [...newActivities, ...state.activity].slice(0, 60),
      };
    });
    save();
  },

  moveOrder: (orderId, status) => {
    const existing = get().orders.find((o) => o.id === orderId);
    if (!existing || existing.status === status) return;
    get().updateOrder(orderId, { status });
  },

  blockOrder: (orderId, reason, note) => {
    const now = new Date().toISOString();
    set((state) => {
      const existing = state.orders.find((o) => o.id === orderId);
      if (!existing || existing.status === 'served') return state;

      const updated: Order = {
        ...existing,
        isBlocked: true,
        blockedReason: reason,
        blockedNote: note?.trim() || undefined,
        blockedAt: now,
        updatedAt: now,
      };

      const nextActivity = [
        createActivity(
          'order_blocked',
          'order',
          orderId,
          `86'd ${existing.ticketNumber} (${existing.title}): ${reason}.`,
        ),
        ...state.activity,
      ].slice(0, 60);

      return {
        orders: state.orders.map((o) => (o.id === orderId ? updated : o)),
        activity: nextActivity,
      };
    });
    save();
  },

  unblockOrder: (orderId) => {
    const now = new Date().toISOString();
    set((state) => {
      const existing = state.orders.find((o) => o.id === orderId);
      if (!existing || !existing.isBlocked) return state;

      const updated: Order = {
        ...existing,
        ...NOT_BLOCKED,
        updatedAt: now,
      };

      const nextActivity = [
        createActivity(
          'order_unblocked',
          'order',
          orderId,
          `Unblocked ${existing.ticketNumber} (${existing.title}).`,
        ),
        ...state.activity,
      ].slice(0, 60);

      return {
        orders: state.orders.map((o) => (o.id === orderId ? updated : o)),
        activity: nextActivity,
      };
    });
    save();
  },

  deleteOrder: (orderId) => {
    set((state) => {
      const existing = state.orders.find((o) => o.id === orderId);
      if (!existing) return state;

      const nextActivity = [
        createActivity(
          'order_deleted',
          'order',
          orderId,
          `Deleted ${existing.ticketNumber} (${existing.title}).`,
        ),
        ...state.activity,
      ].slice(0, 60);

      return {
        orders: state.orders.filter((o) => o.id !== orderId),
        activity: nextActivity,
      };
    });
    save();
  },

  createCrewMember: (input) => {
    const now = new Date().toISOString();
    const member: CrewMember = {
      id: newId('crew'),
      name: input.name.trim(),
      role: input.role.trim(),
      specialty: input.specialty.trim(),
      skills: input.skills.map((s) => s.trim()).filter(Boolean),
      description: input.description.trim(),
      createdAt: now,
    };

    set((state) => {
      const nextActivity = [
        createActivity('crew_added', 'crew', member.id, `Added ${member.name} to the crew.`),
        ...state.activity,
      ].slice(0, 60);

      return {
        crew: [...state.crew, member],
        activity: nextActivity,
      };
    });
    save();
    return member;
  },

  updateCrewMember: (memberId, updates) => {
    set((state) => {
      const existing = state.crew.find((c) => c.id === memberId);
      if (!existing) return state;

      const updated: CrewMember = {
        ...existing,
        name: updates.name !== undefined ? updates.name.trim() : existing.name,
        role: updates.role !== undefined ? updates.role.trim() : existing.role,
        specialty:
          updates.specialty !== undefined ? updates.specialty.trim() : existing.specialty,
        skills:
          updates.skills !== undefined
            ? updates.skills.map((s) => s.trim()).filter(Boolean)
            : existing.skills,
        description:
          updates.description !== undefined ? updates.description.trim() : existing.description,
      };

      const nextActivity = [
        createActivity(
          'crew_updated',
          'crew',
          memberId,
          `Updated crew profile for ${updated.name}.`,
        ),
        ...state.activity,
      ].slice(0, 60);

      return {
        crew: state.crew.map((c) => (c.id === memberId ? updated : c)),
        activity: nextActivity,
      };
    });
    save();
  },

  deleteCrewMember: (memberId) => {
    const now = new Date().toISOString();
    set((state) => {
      const existing = state.crew.find((c) => c.id === memberId);
      if (!existing) return state;

      let unassignedCount = 0;
      const nextOrders = state.orders.map((order) => {
        if (order.assigneeId === memberId) {
          unassignedCount += 1;
          return { ...order, assigneeId: null, updatedAt: now };
        }
        return order;
      });

      const nextActivity = [
        createActivity(
          'crew_removed',
          'crew',
          memberId,
          `Removed ${existing.name} from crew${
            unassignedCount > 0 ? ` (${unassignedCount} order(s) unassigned)` : ''
          }.`,
        ),
        ...state.activity,
      ].slice(0, 60);

      return {
        crew: state.crew.filter((c) => c.id !== memberId),
        orders: nextOrders,
        activity: nextActivity,
      };
    });
    save();
  },

  setCrewAvailability: (memberId, isAvailable, reason) => {
    set((state) => {
      const existing = state.crew.find((c) => c.id === memberId);
      if (!existing) return state;

      const updated: CrewMember = {
        ...existing,
        isAvailable,
        unavailabilityReason: isAvailable ? undefined : reason?.trim() || 'Temporarily unavailable',
      };

      const nextActivity = [
        createActivity(
          'crew_availability_changed',
          'crew',
          memberId,
          isAvailable
            ? `${existing.name} is back on the line (available).`
            : `Marked ${existing.name} as unavailable${
                reason?.trim() ? `: ${reason.trim()}` : ''
              }.`,
        ),
        ...state.activity,
      ].slice(0, 60);

      return {
        crew: state.crew.map((c) => (c.id === memberId ? updated : c)),
        activity: nextActivity,
      };
    });
    save();
  },

  createTemplate: (input) => {
    const now = new Date().toISOString();
    const template: ProjectTemplate = {
      id: newId('tpl'),
      name: input.name.trim(),
      description: input.description.trim(),
      category: input.category.trim(),
      isStarter: false,
      orders: input.orders.map((o) => ({
        ...o,
        id: newId('tord'),
        title: o.title.trim(),
        description: o.description.trim(),
      })),
      createdAt: now,
      updatedAt: now,
    };
    set((state) => ({ templates: [...state.templates, template] }));
    save();
    return template;
  },

  createTemplateFromProject: (projectId, name, description) => {
    const state = get();
    const project = state.projects.find((p) => p.id === projectId);
    if (!project) return null;

    const projectOrders = state.orders.filter((o) => o.projectId === projectId);
    const [sy, sm, sd] = project.startDate.split('-').map(Number);
    const startMs = Date.UTC(sy, sm - 1, sd);

    const templateOrders: Omit<TemplateOrderDef, 'id'>[] = projectOrders.map((order) => {
      let relativeDueDays = 3;
      if (order.dueDate) {
        const [dy, dm, dd] = order.dueDate.split('-').map(Number);
        const dueMs = Date.UTC(dy, dm - 1, dd);
        relativeDueDays = Math.max(0, Math.round((dueMs - startMs) / 86400000));
      }
      return {
        title: order.title,
        description: order.description,
        priority: order.priority,
        relativeDueDays,
      };
    });

    return state.createTemplate({
      name: name.trim() || `${project.name} Special`,
      description: description.trim() || project.description,
      category: project.category,
      orders: templateOrders,
    });
  },

  updateTemplate: (templateId, updates) => {
    const now = new Date().toISOString();
    set((state) => ({
      templates: state.templates.map((tpl) =>
        tpl.id === templateId
          ? {
              ...tpl,
              name: updates.name !== undefined ? updates.name.trim() : tpl.name,
              description:
                updates.description !== undefined ? updates.description.trim() : tpl.description,
              category: updates.category !== undefined ? updates.category.trim() : tpl.category,
              orders: updates.orders ?? tpl.orders,
              updatedAt: now,
            }
          : tpl,
      ),
    }));
    save();
  },

  deleteTemplate: (templateId) => {
    set((state) => ({
      templates: state.templates.filter((t) => t.id !== templateId),
    }));
    save();
  },

  applyTemplate: (templateId, input) => {
    const state = get();
    const template = state.templates.find((t) => t.id === templateId);
    if (!template) return null;

    const now = new Date().toISOString();
    const project: Project = {
      id: newId('proj'),
      name: input.projectName.trim(),
      description: input.description.trim(),
      category: input.category.trim(),
      status: 'active',
      startDate: input.startDate,
      deadline: input.deadline,
      location: input.location?.trim() || undefined,
      isOutdoorEvent: input.isOutdoorEvent,
      createdAt: now,
      updatedAt: now,
    };

    let nextNum = state.nextTicketNumber;
    const newOrders: Order[] = input.orders.map((ord) => {
      const ticketNumber = ticketLabel(nextNum);
      nextNum += 1;
      return {
        id: newId('ord'),
        ticketNumber,
        title: ord.title.trim(),
        description: ord.description.trim(),
        projectId: project.id,
        assigneeId: null, // Never auto-assign fixed crew from templates
        status: 'todo',
        priority: ord.priority,
        dueDate: ord.dueDate,
        createdAt: now,
        updatedAt: now,
      };
    });

    const nextActivity = [
      createActivity(
        'template_applied',
        'project',
        project.id,
        `Applied Chef's Special "${template.name}" to create ${project.name} (${newOrders.length} orders).`,
      ),
      ...state.activity,
    ].slice(0, 60);

    queuePrint(newOrders.map((order) => order.id));
    set((prev) => ({
      projects: [...prev.projects, project],
      orders: [...newOrders, ...prev.orders],
      nextTicketNumber: nextNum,
      activity: nextActivity,
    }));
    save();
    return project;
  },
});

/** The demo at /app: no login, kept in this browser only. */
export const demoKitchen = createKitchenStore(createLocalKeeper());

/** Which kitchen the screens below are showing. The demo, unless a club says otherwise. */
export const KitchenContext = createContext(demoKitchen);

function useCurrentKitchen<T>(selector: (state: KitchenState) => T): T {
  return useStore(useContext(KitchenContext), selector);
}

/** Reads the kitchen on screen. The functions attached to it always mean the demo. */
export const useKitchenStore = Object.assign(useCurrentKitchen, demoKitchen);

export function computeTemplateRelativeDate(startDateIso: string, relativeDays: number): string {
  const [y, m, d] = startDateIso.split('-').map(Number);
  return addDaysToIsoDate(relativeDays, new Date(y, m - 1, d));
}
