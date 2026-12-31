import { z } from 'zod';
import { isValidIsoDate } from './dateUtils';

export const STORAGE_KEY = 'orderup-kitchen-storage';
export const STORAGE_VERSION = 1;

export const projectStatusSchema = z.enum(['planning', 'active', 'completed', 'archived']);
export const orderStatusSchema = z.enum(['todo', 'in-progress', 'served']);
export const orderPrioritySchema = z.enum(['low', 'medium', 'high', 'urgent']);

const isoDateSchema = z.string().refine(isValidIsoDate, {
  message: 'Please enter a valid date (YYYY-MM-DD).',
});

export const closedDateSchema = z
  .object({
    id: z.string().min(1),
    label: z
      .string()
      .trim()
      .min(2, 'Give these dates a name (at least 2 characters).')
      .max(60, 'The name cannot exceed 60 characters.'),
    kind: z.enum(['college-holiday', 'exams', 'other']),
    startDate: isoDateSchema,
    endDate: isoDateSchema,
  })
  .refine((entry) => entry.endDate >= entry.startDate, {
    message: 'The last day cannot be before the first day.',
    path: ['endDate'],
  });

export const venueSchema = z.object({
  name: z.string().min(1),
  address: z.string().min(1),
  osmType: z.enum(['node', 'way', 'relation']).optional(),
  osmId: z.number().int().positive().optional(),
});

/** Accepts "forms.gle/abc" as well as full links, and never anything but a web address. */
export function normaliseWebLink(value: string): string | null {
  const text = value.trim();
  if (!text || /\s/.test(text)) return null;
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[^/:]+\.[^/:]+:\d/.test(text);
  if (hasScheme && !/^https?:\/\//i.test(text)) return null;
  try {
    const url = new URL(hasScheme ? text : `https://${text}`);
    // Without https:// it must end like a real site, so "v1.2" stays plain text
    const looksLikeSite = hasScheme || /\.[a-z]{2,}$/i.test(url.hostname);
    return url.hostname.includes('.') && looksLikeSite && !url.username ? url.href : null;
  } catch {
    return null;
  }
}

export const registrationSchema = z.object({
  url: z.string().refine((url) => normaliseWebLink(url) !== null, {
    message: 'Enter a web link, such as https://forms.gle/your-form.',
  }),
  instructions: z.string().trim().max(200, 'Instructions cannot exceed 200 characters.').optional(),
});

export const workspaceFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Workspace name must be at least 2 characters.')
    .max(80, 'Workspace name cannot exceed 80 characters.'),
  description: z
    .string()
    .trim()
    .min(4, 'Description must be at least 4 characters.')
    .max(240, 'Description cannot exceed 240 characters.'),
});

export const projectFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Project name is required (at least 2 characters).')
      .max(80, 'Project name cannot exceed 80 characters.'),
    description: z
      .string()
      .trim()
      .min(4, 'Please add a short project description.')
      .max(400, 'Description cannot exceed 400 characters.'),
    category: z
      .string()
      .trim()
      .min(2, 'Category is required.')
      .max(40, 'Category cannot exceed 40 characters.'),
    status: projectStatusSchema,
    startDate: isoDateSchema,
    deadline: isoDateSchema,
    location: z.string().trim().max(100, 'Location cannot exceed 100 characters.').optional(),
    isOutdoorEvent: z.boolean(),
  })
  .refine((data) => data.deadline >= data.startDate, {
    message: 'Deadline cannot be earlier than the start date.',
    path: ['deadline'],
  });

export const orderFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Order title is required (at least 2 characters).')
    .max(120, 'Order title cannot exceed 120 characters.'),
  description: z
    .string()
    .trim()
    .max(600, 'Description cannot exceed 600 characters.'),
  projectId: z.string().min(1, 'Please select a project.'),
  assigneeId: z.string().nullable(),
  priority: orderPrioritySchema,
  dueDate: z
    .string()
    .nullable()
    .refine((val) => val === null || val === '' || isValidIsoDate(val), {
      message: 'Please provide a valid deadline date.',
    }),
});

export const crewFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Chef name is required (at least 2 characters).')
    .max(60, 'Name cannot exceed 60 characters.'),
  role: z
    .string()
    .trim()
    .min(2, 'Role is required.')
    .max(60, 'Role cannot exceed 60 characters.'),
  specialty: z
    .string()
    .trim()
    .min(2, 'Specialty is required.')
    .max(80, 'Specialty cannot exceed 80 characters.'),
  skills: z
    .array(z.string().trim().min(1))
    .min(1, 'Add at least one skill (e.g. Design, Logistics).'),
  description: z
    .string()
    .trim()
    .max(240, 'Bio cannot exceed 240 characters.'),
});

// Persisted store schemas (used for safe LocalStorage hydration)
export const persistedWorkspaceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  holidayCountry: z.string().regex(/^[A-Z]{2}$/).optional(),
  holidayRegion: z.string().regex(/^[A-Z]{2}-[A-Z0-9]{1,3}$/).optional(),
  closedDates: z.array(closedDateSchema).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const persistedProjectSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  category: z.string(),
  status: projectStatusSchema,
  startDate: z.string(),
  deadline: z.string(),
  location: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  venue: venueSchema.optional(),
  registration: registrationSchema.optional(),
  isOutdoorEvent: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const blockedReasonSchema = z.enum([
  'Waiting for approval',
  'Missing resources',
  'Venue not confirmed',
  'Dependent task unfinished',
  'Waiting for external response',
  'Other',
]);

export const persistedOrderSchema = z.object({
  id: z.string().min(1),
  ticketNumber: z.string().min(1),
  title: z.string().min(1),
  description: z.string(),
  projectId: z.string().min(1),
  assigneeId: z.string().nullable(),
  status: orderStatusSchema,
  priority: orderPrioritySchema,
  dueDate: z.string().nullable(),
  isBlocked: z.boolean().optional(),
  blockedReason: blockedReasonSchema.optional(),
  blockedNote: z.string().optional(),
  blockedAt: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const persistedCrewSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  role: z.string(),
  specialty: z.string(),
  skills: z.array(z.string()),
  description: z.string(),
  avatar: z.string().optional(),
  isAvailable: z.boolean().optional(),
  unavailabilityReason: z.string().optional(),
  createdAt: z.string(),
});

export const persistedTemplateOrderSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string(),
  priority: orderPrioritySchema,
  relativeDueDays: z.number().int(),
  suggestedRole: z.string().optional(),
});

export const persistedTemplateSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  category: z.string(),
  isStarter: z.boolean(),
  orders: z.array(persistedTemplateOrderSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const persistedActivitySchema = z.object({
  id: z.string().min(1),
  actionType: z.string(),
  entityType: z.enum(['order', 'project', 'crew', 'workspace']),
  entityId: z.string(),
  description: z.string(),
  timestamp: z.string(),
});

export const persistedKitchenDataSchema = z.object({
  version: z.number().int().nonnegative(),
  workspace: persistedWorkspaceSchema,
  projects: z.array(persistedProjectSchema),
  orders: z.array(persistedOrderSchema),
  crew: z.array(persistedCrewSchema),
  activity: z.array(persistedActivitySchema),
  templates: z.array(persistedTemplateSchema).optional(),
  nextTicketNumber: z.number().int().positive(),
  selectedProjectId: z.string().min(1).default('all'),
});

export type PersistedKitchenData = z.infer<typeof persistedKitchenDataSchema>;
