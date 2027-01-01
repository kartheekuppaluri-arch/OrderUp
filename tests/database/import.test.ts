import { beforeEach, describe, expect, it } from 'vitest';
import { person, type Person } from '../localSupabase';
import { change, join, look, ok, order, project, refused, startClub } from './club';

const at = '2026-12-01T10:00:00.000Z';
const ticket = (id: string, number: string) => ({
  id, ticketNumber: number, title: `Task ${id}`, description: '', projectId: 'p1', assigneeId: 'c1',
  status: 'todo', priority: 'medium', dueDate: null, isBlocked: false, createdAt: at,
});
/** A kitchen as a browser keeps it, with the ids it really has: short, and the same in every browser. */
const kitchen = () => ({
  workspace: { name: 'Old club', closedDates: [{ id: 'd1', date: '2027-03-01', name: 'Exams' }] },
  crew: [{ id: 'c1', name: 'Maya', role: 'Design', specialty: '', skills: ['posters'], description: '', isAvailable: true, createdAt: at }],
  projects: [{ id: 'p1', name: 'Tech Fest', description: '', category: 'Event', status: 'active', startDate: '2027-02-01', deadline: '2027-02-10', isOutdoorEvent: false, createdAt: at }],
  orders: [ticket('o1', 'ORD-007'), ticket('o2', 'ORD-007'), ticket('o3', 'odd')],
  templates: [{ id: 't1', name: 'Meetup', description: '', category: 'Event', orders: [], createdAt: at }],
  activity: [{ id: 'a1', actionType: 'order_created', entityType: 'order', entityId: 'o1', description: 'Created Task o1', timestamp: at }],
  nextTicketNumber: 12,
});

let owner: Person;
let club: { id: string; slug: string };
beforeEach(async () => {
  owner = await person('Olivia');
  club = await startClub(owner);
});
const bring = (data: unknown, id = crypto.randomUUID(), who = owner) =>
  who.db.rpc('import_kitchen', { p_club: club.id, p_import: id, p_data: data });

describe('moving a kitchen in', () => {
  it('brings everything, keeps free ticket numbers and counts on from there', async () => {
    expect(await ok(bring(kitchen()))).toEqual({ projects: 1, crew: 1, orders: 3, templates: 1, closedDates: 1, activity: 1 });
    const now = await look(owner, club.slug);
    const numbers = Object.fromEntries(now.orders.map((one) => [one.title, one.number]));
    expect(numbers['Task o1']).toBe(7);
    expect(new Set(Object.values(numbers)).size).toBe(3);
    const maya = now.members.find((one) => one.name === 'Maya')!;
    expect(now.orders.every((one) => one.assignee_id === maya.id)).toBe(true);
    expect(maya.user_id).toBeNull();

    await ok(change(owner, club.id, [order(now.projects[0].id, { title: 'New' })]));
    const next = (await look(owner, club.slug)).orders.find((one) => one.title === 'New')!;
    expect(next.number).toBeGreaterThanOrEqual(12);
  });

  it('adds nothing the second time, and only what is new the third', async () => {
    const id = crypto.randomUUID();
    const first = await ok(bring(kitchen(), id));
    expect(await ok(bring(kitchen(), id))).toEqual(first);
    expect(await ok(bring(kitchen()))).toMatchObject({ projects: 0, crew: 0, orders: 0, templates: 0, closedDates: 0 });
    const more = kitchen();
    more.orders.push(ticket('o4', 'ORD-008'));
    expect(await ok(bring(more))).toMatchObject({ projects: 0, orders: 1 });
    expect((await look(owner, club.slug)).orders).toHaveLength(4);
  });

  it('does not renumber or replace what the club already has', async () => {
    const plan = project();
    await ok(change(owner, club.id, [plan, order(plan.id)]));
    await ok(bring(kitchen()));
    const now = await look(owner, club.slug);
    expect(now.orders.find((one) => one.title === 'Book the hall')!.number).toBe(1);
    expect(now.orders.map((one) => one.number).sort()).toEqual([1, 2, 3, 4]);
  });

  it('brings all of it or none of it', async () => {
    const broken = kitchen();
    broken.orders[2].status = 'nonsense';
    await refused(bring(broken));
    const now = await look(owner, club.slug);
    expect([now.projects.length, now.orders.length, now.members.length]).toEqual([0, 0, 1]);
  });

  it('is for organisers', async () => {
    const chef = await join('Chitra', owner, club);
    await refused(bring(kitchen(), undefined, chef), 'PT403');
  });
});

describe('taking it back out', () => {
  it('leaves the club as it was', async () => {
    const plan = project();
    await ok(change(owner, club.id, [plan, order(plan.id)]));
    const before = await look(owner, club.slug);
    const id = crypto.randomUUID();
    await ok(bring(kitchen(), id));
    await ok(owner.db.rpc('undo_import', { p_import: id }));
    const after = await look(owner, club.slug);
    expect(after.orders).toEqual(before.orders);
    expect(after.projects).toEqual(before.projects);
    expect(after.members).toEqual(before.members);
    expect(after.club.closed_dates).toEqual(before.club.closed_dates);
  });

  it('is refused once someone has worked on it', async () => {
    const id = crypto.randomUUID();
    await ok(bring(kitchen(), id));
    const { orders } = await look(owner, club.slug);
    await ok(change(owner, club.id, [{ entity: 'order', id: orders[0].id, op: 'update', set: { status: 'in-progress' }, was: { status: 'todo' } }]));
    await refused(owner.db.rpc('undo_import', { p_import: id }), 'PT409');
    expect((await look(owner, club.slug)).orders).toHaveLength(3);
  });
});

describe('people waiting at the door', () => {
  it('shows their address to organisers only', async () => {
    const chef = await join('Chitra', owner, club);
    const { token } = (await ok(owner.db.rpc('create_invitation', { p_club: club.id, p_needs_approval: true, p_max_uses: 5 }))) as { token: string };
    const pia = await person('Pia');
    await ok(pia.db.rpc('accept_invitation', { p_token: token, p_name: 'Pia' }));
    expect(await ok(owner.db.rpc('join_requests', { p_club: club.id }))).toMatchObject([{ name: 'Pia', email: pia.email }]);
    await refused(chef.db.rpc('join_requests', { p_club: club.id }), 'PT403');
    await refused(pia.db.rpc('join_requests', { p_club: club.id }), 'PT403');
    expect(JSON.stringify(await look(chef, club.slug))).not.toContain(pia.email);
  });
});
