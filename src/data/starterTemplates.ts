import type { ProjectTemplate } from '@/types';

/** Starters first (the saved copy when there is one), then each custom template once. */
export function withStarterTemplates(templates: ProjectTemplate[] = []): ProjectTemplate[] {
  const byId = new Map(
    [...createStarterTemplates(), ...templates].map((template) => [template.id, template]),
  );
  return [...byId.values()];
}

export function createStarterTemplates(
  referenceIso: string = new Date().toISOString(),
): ProjectTemplate[] {
  return [
    {
      id: 'tpl-workshop',
      name: 'Workshop',
      description: 'End-to-end checklist for a hands-on technical or design workshop.',
      category: 'Workshop',
      isStarter: true,
      createdAt: referenceIso,
      updatedAt: referenceIso,
      orders: [
        {
          id: 'tord-w1',
          title: 'Confirm speaker',
          description: 'Lock speaker availability, topic abstract, and session timing.',
          priority: 'urgent',
          relativeDueDays: 2,
          suggestedRole: 'Operations Lead',
        },
        {
          id: 'tord-w2',
          title: 'Book venue',
          description: 'Reserve lab or seminar hall with projector and seating capacity.',
          priority: 'urgent',
          relativeDueDays: 3,
          suggestedRole: 'Logistics Lead',
        },
        {
          id: 'tord-w3',
          title: 'Prepare presentation',
          description: 'Assemble slide deck, starter code repository, and handout links.',
          priority: 'high',
          relativeDueDays: 5,
          suggestedRole: 'Development Lead',
        },
        {
          id: 'tord-w4',
          title: 'Create promotional material',
          description: 'Design event poster and social teaser for campus channels.',
          priority: 'medium',
          relativeDueDays: 4,
          suggestedRole: 'Design Lead',
        },
        {
          id: 'tord-w5',
          title: 'Publish registration form',
          description: 'Launch attendee registration form and test confirmation emails.',
          priority: 'high',
          relativeDueDays: 4,
          suggestedRole: 'Development Lead',
        },
        {
          id: 'tord-w6',
          title: 'Arrange equipment',
          description: 'Verify extension cords, mics, HDMI adapters, and Wi-Fi backup.',
          priority: 'medium',
          relativeDueDays: 6,
          suggestedRole: 'Logistics Lead',
        },
      ],
    },
    {
      id: 'tpl-hackathon',
      name: 'Hackathon',
      description: 'Core operational orders for a 24-hour or weekend club hackathon.',
      category: 'Hackathon',
      isStarter: true,
      createdAt: referenceIso,
      updatedAt: referenceIso,
      orders: [
        {
          id: 'tord-h1',
          title: 'Confirm sponsors',
          description: 'Finalise sponsor tiers, deliverables, and prize commitments.',
          priority: 'urgent',
          relativeDueDays: 3,
          suggestedRole: 'Marketing Lead',
        },
        {
          id: 'tord-h2',
          title: 'Finalise venue',
          description: 'Confirm overnight hall access, power strips, and security clearance.',
          priority: 'urgent',
          relativeDueDays: 4,
          suggestedRole: 'Logistics Lead',
        },
        {
          id: 'tord-h3',
          title: 'Publish registration',
          description: 'Open team registration portal with track selection and rules.',
          priority: 'high',
          relativeDueDays: 5,
          suggestedRole: 'Development Lead',
        },
        {
          id: 'tord-h4',
          title: 'Arrange judging panel',
          description: 'Invite alumni/industry judges and share evaluation rubric.',
          priority: 'high',
          relativeDueDays: 8,
          suggestedRole: 'Operations Lead',
        },
        {
          id: 'tord-h5',
          title: 'Prepare participant kits',
          description: 'Order badges, lanyards, stickers, and welcome handouts.',
          priority: 'medium',
          relativeDueDays: 10,
          suggestedRole: 'Design Lead',
        },
        {
          id: 'tord-h6',
          title: 'Finalise event schedule',
          description: 'Publish check-in, hacking, mentor rounds, and demo-day timeline.',
          priority: 'medium',
          relativeDueDays: 11,
          suggestedRole: 'Operations Lead',
        },
      ],
    },
    {
      id: 'tpl-recruitment',
      name: 'Club Recruitment',
      description: 'Structured semester intake workflow for new club members.',
      category: 'Recruitment',
      isStarter: true,
      createdAt: referenceIso,
      updatedAt: referenceIso,
      orders: [
        {
          id: 'tord-r1',
          title: 'Prepare recruitment poster',
          description: 'Design posters and digital announcements highlighting open domains.',
          priority: 'high',
          relativeDueDays: 2,
          suggestedRole: 'Design Lead',
        },
        {
          id: 'tord-r2',
          title: 'Publish application form',
          description: 'Set up domain-specific questions and portfolio upload links.',
          priority: 'urgent',
          relativeDueDays: 3,
          suggestedRole: 'Development Lead',
        },
        {
          id: 'tord-r3',
          title: 'Finalise selection criteria',
          description: 'Align domain leads on interview rubric and evaluation weights.',
          priority: 'medium',
          relativeDueDays: 5,
          suggestedRole: 'Operations Lead',
        },
        {
          id: 'tord-r4',
          title: 'Schedule interviews',
          description: 'Assign interview slots and book quiet rooms for shortlisted applicants.',
          priority: 'high',
          relativeDueDays: 8,
          suggestedRole: 'Operations Lead',
        },
        {
          id: 'tord-r5',
          title: 'Prepare onboarding material',
          description: 'Update club handbook, Discord channels, and starter orientation deck.',
          priority: 'low',
          relativeDueDays: 12,
          suggestedRole: 'Marketing Lead',
        },
      ],
    },
  ];
}
