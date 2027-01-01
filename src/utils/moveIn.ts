import type { PersistedKitchenData } from './validation';

export interface PreparedKitchen {
  data: PersistedKitchenData;
  /** What had to be adjusted, in words. Shown before anything is copied. */
  notes: string[];
}

/**
 * A browser accepts a few things a club does not, such as a project that ends before it starts.
 * They are put right here, and every adjustment is listed.
 */
export function prepareForClub(original: PersistedKitchenData): PreparedKitchen {
  const notes: string[] = [];
  const fit = (what: string, text: string, length: number): string => {
    if (text.length <= length) return text;
    notes.push(`${what} was shortened to ${length} characters.`);
    return text.slice(0, length);
  };

  const projects = original.projects.map((project) => {
    const name = fit(`The name of "${project.name.slice(0, 40)}..."`, project.name, 80);
    const next = {
      ...project,
      name,
      description: fit(`The description of ${name}`, project.description, 2000),
      category: fit(`The category of ${name}`, project.category, 80),
      location: project.location && fit(`The location of ${name}`, project.location, 200),
    };
    if (next.deadline < next.startDate) {
      notes.push(`${name} ended before it started, so it now starts on its last day, ${next.deadline}.`);
      next.startDate = next.deadline;
    }
    return next;
  });

  const orders = original.orders.map((order) => ({
    ...order,
    title: fit(`The title of ${order.ticketNumber}`, order.title, 200),
    description: fit(`The notes of ${order.ticketNumber}`, order.description, 4000),
    blockedNote: order.blockedNote && fit(`The blocker note of ${order.ticketNumber}`, order.blockedNote, 600),
  }));

  const crew = original.crew.map((member) => {
    const name = fit(`The name of ${member.name.slice(0, 40)}`, member.name, 80);
    return {
      ...member,
      name,
      role: fit(`The role of ${name}`, member.role, 80),
      specialty: fit(`The specialty of ${name}`, member.specialty, 120),
      description: fit(`The bio of ${name}`, member.description, 1000),
      unavailabilityReason:
        member.unavailabilityReason && fit(`Why ${name} is away`, member.unavailabilityReason, 200),
    };
  });

  const templates = original.templates?.map((template) => ({
    ...template,
    name: fit(`The name of ${template.name.slice(0, 40)}`, template.name, 120),
    description: fit(`The description of ${template.name}`, template.description, 2000),
    category: fit(`The category of ${template.name}`, template.category, 80),
  }));

  return { data: { ...original, projects, orders, crew, templates }, notes };
}
