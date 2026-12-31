import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClosedDate, Order, Project } from '@/types';
import {
  fetchHolidayCountries,
  fetchHolidays,
  HOLIDAY_CACHE_KEY,
  parseHolidays,
} from '@/services/holidayService';
import { mapEmbedUrl, parseVenues, searchVenues } from '@/services/venueService';
import {
  buildQrUrl,
  DEFAULT_QR_STYLE,
  fetchQrSvg,
  generateQrCode,
  parseQrContent,
  qrColorProblem,
} from '@/services/qrService';
import {
  CALENDAR_SCOPES,
  disconnectGoogle,
  getGoogleClientId,
  listOwnedCalendars,
  sendToGoogleCalendar,
  signInToGoogle,
} from '@/services/googleCalendarService';
import { useCalendarStore } from '@/store/useCalendarStore';
import { useKitchenStore, hydrateKitchenData } from '@/store/useKitchenStore';
import {
  buildCalendarItems,
  buildIcsFile,
  googleCalendarLink,
  toCalendarId,
  toGoogleEvent,
} from '@/utils/calendarEvents';
import { buildWorkspaceExportJson, parseAndValidateImportJson } from '@/utils/exportImport';
import {
  buildScheduleInsights,
  getDateFlags,
  getDeadlineClashes,
  getNearbyDates,
  getRunUp,
} from '@/utils/schedule';
import { normaliseWebLink, STORAGE_KEY } from '@/utils/validation';

type Reply = Response | Error;
function mockFetch(reply: (url: string, init: RequestInit) => Reply | Promise<Reply>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const result = await reply(String(input), init ?? {});
    if (result instanceof Error) throw result;
    return result;
  });
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const offline = () => new TypeError('offline');

const project = (updates: Partial<Project> = {}): Project => ({
  id: 'proj-1',
  name: 'Robotics Workshop',
  description: 'Build a line follower.',
  category: 'Workshop',
  status: 'active',
  startDate: '2027-01-04',
  deadline: '2027-01-26',
  isOutdoorEvent: false,
  createdAt: '',
  updatedAt: '',
  ...updates,
});
const order = (id: string, dueDate: string | null, updates: Partial<Order> = {}): Order => ({
  id,
  ticketNumber: `ORD-${id}`,
  title: `Task ${id}`,
  description: '',
  projectId: 'proj-1',
  assigneeId: null,
  status: 'todo',
  priority: 'high',
  dueDate,
  createdAt: '',
  updatedAt: '',
  ...updates,
});
const exams: ClosedDate = {
  id: 'c1', label: 'Exams', kind: 'exams', startDate: '2027-01-18', endDate: '2027-01-21',
};
const republicDay = { date: '2027-01-26', name: 'Republic Day', nationwide: true };
const context = { holidays: [republicDay], closedDates: [exams] };

beforeEach(() => {
  window.localStorage.clear();
  useKitchenStore.getState().resetDemoData();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('TurnShift holidays', () => {
  const entry = (date: string, name: string, extra: object = {}) => ({ date, name: { en: name }, ...extra });
  const reply = (...holidays: object[]) => json({ holidays });
  const pongal = entry('2027-01-15', 'Pongal', { regions: ['IN-TN'] });
  const republic = entry('2027-01-26', 'Republic Day');

  it('tells nationwide days from state ones, and marks dates that may move', () => {
    const payload = { holidays: [republic, pongal, entry('2027-03-10', 'Eid', { toBeConfirmed: true })] };
    expect(parseHolidays(payload, 'IN')).toEqual([
      { date: '2027-01-15', name: 'Pongal', nationwide: false },
      { date: '2027-01-26', name: 'Republic Day', nationwide: true },
      { date: '2027-03-10', name: 'Eid', nationwide: true, tentative: true },
    ]);
    // Asked about the state itself, its own holidays count in full
    expect(parseHolidays(payload, 'IN-TN')[0]).toMatchObject({ name: 'Pongal', nationwide: true });
  });

  it('asks for the country, state and year once, sends no key, and then uses the cache', async () => {
    const spy = mockFetch(() => reply(pongal));
    const first = await fetchHolidays('IN-TN', 2027);
    expect(first).toMatchObject({ status: 'ok', stale: false });
    expect(await fetchHolidays('IN-TN', 2027)).toEqual(first);
    expect(spy).toHaveBeenCalledTimes(1);
    const url = new URL(String(spy.mock.calls[0][0]));
    expect(url.origin + url.pathname).toBe('https://turnshift.app/api/v1/free/holidays');
    expect(Object.fromEntries(url.searchParams)).toEqual({ country: 'IN', region: 'IN-TN', year: '2027' });
    expect(new Headers(spy.mock.calls[0][1]?.headers).has('authorization')).toBe(false);
    await fetchHolidays('IN', 2027);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(String(spy.mock.calls[1][0])).not.toContain('region');
  });

  it('says there is no data for an uncovered place or an empty year', async () => {
    mockFetch(() => json({ error: 'Unsupported' }, 400));
    expect(await fetchHolidays('IN', 2099)).toEqual({ status: 'no_data' });
    mockFetch(() => reply());
    expect(await fetchHolidays('IN', 2027)).toEqual({ status: 'no_data' });
  });

  it('reports failures and unreadable replies without inventing dates', async () => {
    for (const bad of [offline(), json({ nope: true }), json({}, 500), reply(entry('2027-02-31', 'Never'))]) {
      mockFetch(() => bad);
      expect(await fetchHolidays('IN', 2027)).toEqual({ status: 'error' });
    }
    expect(window.localStorage.getItem(HOLIDAY_CACHE_KEY)).toBeNull();
  });

  it('refreshes after a day, and falls back to the old answer marked as stale', async () => {
    mockFetch(() => reply(republic));
    await fetchHolidays('IN', 2027);
    const cache = JSON.parse(window.localStorage.getItem(HOLIDAY_CACHE_KEY) ?? '{}');
    cache['IN:2027'].savedAt -= 25 * 60 * 60 * 1000;
    window.localStorage.setItem(HOLIDAY_CACHE_KEY, JSON.stringify(cache));
    const spy = mockFetch(offline);
    expect(await fetchHolidays('IN', 2027)).toMatchObject({ status: 'ok', stale: true });
    expect(spy).toHaveBeenCalled();
  });

  it('survives a damaged cache and clears the one left by the previous service', async () => {
    window.localStorage.setItem(HOLIDAY_CACHE_KEY, '{broken');
    window.localStorage.setItem('orderup-holiday-cache', '{"IN:2027":{"savedAt":1,"holidays":[]}}');
    mockFetch(() => reply(republic));
    expect((await fetchHolidays('IN', 2027)).status).toBe('ok');
    expect(window.localStorage.getItem('orderup-holiday-cache')).toBeNull();
  });

  it('reads countries with their states', async () => {
    mockFetch(() => json({ countries: [{ code: 'IN', name: 'India', regions: [{ code: 'IN-TN', name: 'Tamil Nadu' }] }, { code: 'SG', name: 'Singapore' }] }));
    expect(await fetchHolidayCountries()).toEqual([
      { code: 'IN', name: 'India', regions: [{ code: 'IN-TN', name: 'Tamil Nadu' }] },
      { code: 'SG', name: 'Singapore', regions: [] },
    ]);
  });
});

describe('schedule warnings', () => {
  it('flags closed dates, holidays and weekends', () => {
    expect(getDateFlags('2027-01-21', context).map((f) => f.label)).toEqual(['Exams']);
    expect(getDateFlags('2027-01-22', context)).toEqual([]);
    expect(getDateFlags('2027-01-26', context)[0]).toMatchObject({ kind: 'holiday', strong: true });
    expect(getDateFlags('2027-01-23', context)).toEqual([
      { kind: 'weekend', label: 'Saturday', strong: false },
    ]);
    expect(getDateFlags(null, context)).toEqual([]);
    expect(
      getDateFlags('2027-03-26', { closedDates: [], holidays: [{ date: '2027-03-26', name: 'Good Friday', nationwide: false }] })[0],
    ).toMatchObject({ label: 'Good Friday (some regions)', strong: false });
  });

  it('counts the days a crew really has', () => {
    // Fri 15 Jan to Mon 25 Jan: 11 days, two weekends, four exam days
    expect(getRunUp('2027-01-26', context, '2027-01-15')).toEqual({ daysLeft: 11, usableDays: 3, lostDays: 4 });
    expect(getRunUp('2027-01-10', context, '2027-01-15')).toEqual({ daysLeft: 0, usableDays: 0, lostDays: 0 });
  });

  it('lists what is close to the event', () => {
    expect(getNearbyDates('2027-01-26', context).map((d) => d.label)).toEqual(['Exams', 'Republic Day']);
    expect(getNearbyDates('2027-03-10', context)).toEqual([]);
  });

  it('checks only open orders that are not already late', () => {
    const orders = [
      order('1', '2027-01-20'),
      order('2', '2027-01-20', { status: 'served' }),
      order('3', '2027-01-02'),
      order('4', null),
      order('5', '2027-01-22'),
    ];
    expect(getDeadlineClashes(orders, context, '2027-01-15').map((c) => c.order.id)).toEqual(['1']);
  });

  it('explains the pressure in words and never touches the orders', () => {
    const orders = [order('1', '2027-01-20'), order('2', '2027-01-23')];
    const before = JSON.stringify(orders);
    const insights = buildScheduleInsights([project()], orders, context, '2027-01-15');
    expect(insights.map((i) => i.id)).toEqual([
      'event-on-closed-day-proj-1', 'deadlines-on-holidays', 'short-run-up', 'weekend-deadlines',
    ]);
    expect(insights[2].title).toBe('3 working days left, not 11');
    expect(JSON.stringify(orders)).toBe(before);
    expect(buildScheduleInsights([project({ status: 'completed' })], orders, context, '2027-01-15')).toEqual([]);
  });

  it('sums up state holidays that share a date, and says when a date may move', () => {
    const regional = ['Pongal', 'Magh Bihu', 'Makar Sankranti'].map((name) => ({ date: '2027-01-15', name, nationwide: false }));
    const flags = getDateFlags('2027-01-15', { closedDates: [], holidays: regional });
    expect(flags).toHaveLength(1);
    expect(flags[0]).toMatchObject({ label: 'Pongal and 2 more (some regions)', strong: false });
    const eid = { date: '2027-03-10', name: 'Eid', nationwide: true, tentative: true };
    expect(getDateFlags('2027-03-10', { closedDates: [], holidays: [eid] })[0].label).toContain('date may change');
  });
});

describe('saved workspaces', () => {
  const store = () => useKitchenStore.getState();

  it('keeps the holiday state, clears it with the country, and drops a broken one', () => {
    store().setHolidayPlace('IN', 'IN-KA');
    expect(hydrateKitchenData().data.workspace).toMatchObject({ holidayCountry: 'IN', holidayRegion: 'IN-KA' });
    store().setHolidayPlace('SG');
    expect(store().workspace.holidayRegion).toBeUndefined();
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
    saved.workspace.holidayRegion = 'nonsense';
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    const { workspace } = hydrateKitchenData().data;
    expect(workspace.name).toBe(store().workspace.name);
    expect(workspace.holidayRegion).toBeUndefined();
  });

  it('saves, edits, removes, exports and imports closed dates', () => {
    store().saveClosedDates([exams]);
    store().saveClosedDates([{ ...exams, label: 'Finals' }]);
    expect(store().workspace.closedDates?.filter((d) => d.id === 'c1')).toEqual([{ ...exams, label: 'Finals' }]);
    expect(hydrateKitchenData().data.workspace.closedDates).toEqual(store().workspace.closedDates);
    const { workspace, projects, orders, crew, activity, templates, nextTicketNumber, selectedProjectId } = store();
    const imported = parseAndValidateImportJson(
      buildWorkspaceExportJson({ version: 1, workspace, projects, orders, crew, activity, templates, nextTicketNumber, selectedProjectId }),
    );
    expect(imported.ok && imported.data.workspace.closedDates).toEqual(workspace.closedDates);
    store().removeClosedDate('c1');
    expect(store().workspace.closedDates?.some((d) => d.id === 'c1')).toBe(false);
  });

  it('opens a workspace saved before any of this existed', () => {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
    delete saved.workspace.closedDates;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    const { data, recovery } = hydrateKitchenData();
    expect(recovery).toBeNull();
    expect(data.projects).toHaveLength(3);
  });

  it('loses only the damaged entry, not every closed date or the project', () => {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
    saved.workspace.closedDates = [exams, { id: 'bad', label: 'Broken', startDate: 'soon' }];
    saved.projects[0].venue = { name: 42 };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    const { data, recovery } = hydrateKitchenData();
    expect(data.workspace.closedDates).toEqual([exams]);
    expect(data.projects).toHaveLength(3);
    expect(data.projects[0].venue).toBeUndefined();
    expect(recovery?.issues).toHaveLength(2);
  });

  it('keeps a pinned venue when the location note changes, and clears it when removed', () => {
    const id = store().projects[0].id;
    const get = () => store().projects[0];
    const venue = { name: 'VIT', address: 'VIT, Vellore' };
    store().updateProject(id, { venue, latitude: 12.97, longitude: 79.16 });
    store().updateProject(id, { location: 'Hall B' });
    expect(get()).toMatchObject({ venue, latitude: 12.97, location: 'Hall B' });
    expect(hydrateKitchenData().data.projects[0].venue).toEqual(venue);
    store().updateProject(id, { venue: undefined, latitude: undefined, longitude: undefined });
    expect(get().venue).toBeUndefined();
    expect(get().latitude).toBeUndefined();
  });
});

describe('Nominatim venue search', () => {
  const place = {
    lat: '12.9697', lon: '79.1606', name: 'VIT', display_name: 'VIT, Katpadi, Vellore, India',
    osm_type: 'relation', osm_id: 15931944,
  };

  it('reads places and skips broken ones', () => {
    expect(parseVenues([place, { lat: 'x' }, { ...place, name: '', lat: '95' }])).toEqual([
      {
        name: 'VIT', address: place.display_name, latitude: 12.9697, longitude: 79.1606,
        osmType: 'relation', osmId: 15931944,
      },
    ]);
    expect(parseVenues([{ ...place, name: null }])[0].name).toBe('VIT');
    expect(() => parseVenues({ error: 'no' })).toThrow();
  });

  it('answers a repeated search from the cache, and ignores very short ones', async () => {
    const spy = mockFetch(() => json([place]));
    expect((await searchVenues('  VIT   Vellore ')).status).toBe('ok');
    expect((await searchVenues('vit vellore')).status).toBe('ok');
    expect(await searchVenues('vi')).toEqual({ status: 'too_short' });
    expect(spy).toHaveBeenCalledTimes(1);
    const url = new URL(String(spy.mock.calls[0][0]));
    expect(url.origin + url.pathname).toBe('https://nominatim.openstreetmap.org/search');
    expect(url.searchParams.get('q')).toBe('VIT Vellore');
  });

  it('spaces requests at least a second apart', async () => {
    vi.useFakeTimers();
    const times: number[] = [];
    mockFetch(() => {
      times.push(Date.now());
      return json([place]);
    });
    const all = Promise.all(['Chennai', 'Mumbai', 'Delhi'].map(searchVenues));
    await vi.advanceTimersByTimeAsync(5000);
    await all;
    expect(times).toHaveLength(3);
    expect(times[1] - times[0]).toBeGreaterThanOrEqual(1000);
    expect(times[2] - times[1]).toBeGreaterThanOrEqual(1000);
  });

  it('tells nothing found, too busy and unreachable apart', async () => {
    vi.useFakeTimers();
    const run = async (query: string) => {
      const result = searchVenues(query);
      await vi.advanceTimersByTimeAsync(1500);
      return (await result).status;
    };
    mockFetch(() => json([]));
    expect(await run('nowhere at all')).toBe('none');
    mockFetch(() => new Response('', { status: 429 }));
    expect(await run('busy place')).toBe('busy');
    mockFetch(offline);
    expect(await run('offline place')).toBe('error');
    mockFetch(() => json({ error: 'odd' }));
    expect(await run('odd place')).toBe('error');
  });

  it('centres the map on the pin', () => {
    expect(mapEmbedUrl(12.97, 79.16)).toContain('marker=12.97%2C79.16');
  });
});

describe('QR codes', () => {
  const png = () => new Response(new Blob(['png'], { type: 'image/png' }), { headers: { 'Content-Type': 'image/png' } });
  const reading = (data: string | null) => json([{ type: 'qrcode', symbol: [{ seq: 0, data, error: null }] }]);

  it('completes links, keeps text, and refuses unsafe or empty input', () => {
    expect(parseQrContent(' forms.gle/abc ')).toEqual({ ok: true, value: 'https://forms.gle/abc', isLink: true });
    expect(parseQrContent('Meet at Gate 2')).toEqual({ ok: true, value: 'Meet at Gate 2', isLink: false });
    expect(parseQrContent('v1.2')).toMatchObject({ isLink: false });
    expect(parseQrContent('a@b.com')).toMatchObject({ isLink: false });
    for (const bad of ['', '  ', 'javascript:alert(1)', 'https://', 'x'.repeat(601)]) {
      expect(parseQrContent(bad).ok).toBe(false);
    }
    expect(normaliseWebLink('ftp://x.com')).toBeNull();
  });

  it('builds the API address from the chosen look and protects the empty border', () => {
    const url = new URL(
      buildQrUrl('https://a.com/?x=1&y=é', { ...DEFAULT_QR_STYLE, size: 5000, margin: 0, errorCorrection: 'H' }, 'svg'),
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      data: 'https://a.com/?x=1&y=é', size: '1000x1000', format: 'svg', ecc: 'H', qzone: '4',
      color: '292827', bgcolor: 'faf6ec', 'charset-source': 'UTF-8', 'charset-target': 'UTF-8',
    });
  });

  it('blocks colours that phones struggle with', () => {
    expect(qrColorProblem(DEFAULT_QR_STYLE)).toBeNull();
    expect(qrColorProblem({ color: '#C83E32', background: '#FAF6EC' })).toBeNull();
    expect(qrColorProblem({ color: '#FFFFFF', background: '#000000' })).toMatch(/darker/);
    expect(qrColorProblem({ color: '#C48A1E', background: '#FAF6EC' })).toMatch(/too close/);
  });

  it('counts a code as made only after it reads back correctly', async () => {
    const make = (check: () => Reply) => {
      mockFetch((url) => (url.includes('read-qr-code') ? check() : png()));
      return generateQrCode('https://a.com/', DEFAULT_QR_STYLE);
    };
    expect(await make(() => reading('https://a.com/'))).toMatchObject({ status: 'ok', checked: true });
    expect(await make(() => reading(null))).toEqual({ status: 'unreadable' });
    expect(await make(() => reading('https://b.com/'))).toEqual({ status: 'unreadable' });
    expect(await make(offline)).toMatchObject({ status: 'ok', checked: false });
  });

  it('reports a failed service or a reply that is not a picture', async () => {
    mockFetch(offline);
    expect(await generateQrCode('x', DEFAULT_QR_STYLE)).toEqual({ status: 'error' });
    mockFetch(() => new Response('malformed', { headers: { 'Content-Type': 'text/plain' } }));
    expect(await generateQrCode('x', DEFAULT_QR_STYLE)).toEqual({ status: 'error' });
    await expect(fetchQrSvg('x', DEFAULT_QR_STYLE)).rejects.toThrow();
  });
});

describe('calendar entries', () => {
  const orders = [
    order('a', '2027-01-20', { assigneeId: 'm', description: 'Book; the, hall' }),
    order('b', '2027-01-21', { priority: 'low' }),
    order('c', '2027-01-22', { status: 'served' }),
    order('d', null),
    order('e', '2027-01-20', { projectId: 'other' }),
  ];
  const crew = [{ id: 'm', name: 'Meera Rao', role: '', specialty: '', skills: [], description: '', createdAt: '' }];

  it('includes the event, the planning start and the chosen deadlines', () => {
    const titles = (choice: 'important' | 'all' | 'none') =>
      buildCalendarItems(project(), orders, crew, choice).map((i) => i.title);
    expect(titles('none')).toEqual(['Robotics Workshop', 'Planning starts: Robotics Workshop']);
    expect(titles('important').slice(2)).toEqual(['Due: Task a']);
    expect(titles('all').slice(2)).toEqual(['Due: Task a', 'Due: Task b']);
    expect(buildCalendarItems(project(), orders, crew, 'all')[2].description).toContain('Chef: Meera Rao');
  });

  it('uses all-day dates that no timezone can shift, across month and leap ends', () => {
    const on = (deadline: string) => {
      const event = toGoogleEvent(buildCalendarItems(project({ deadline }), [], [], 'none')[0], 'proj-1');
      return [event.start, event.end];
    };
    expect(on('2027-12-31')).toEqual([{ date: '2027-12-31' }, { date: '2028-01-01' }]);
    expect(on('2028-02-28')).toEqual([{ date: '2028-02-28' }, { date: '2028-02-29' }]);
    expect(on('2027-03-28')).toEqual([{ date: '2027-03-28' }, { date: '2027-03-29' }]);
  });

  it('gives each record a fixed id that Google accepts', () => {
    expect(toCalendarId('event', 'proj-techfest')).toBe(toCalendarId('event', 'proj-techfest'));
    expect(toCalendarId('event', 'proj-é_Z')).toMatch(/^[a-v0-9]{5,1024}$/);
    expect(toCalendarId('event', 'x')).not.toBe(toCalendarId('milestone', 'x'));
  });

  it('writes a valid calendar file and link', () => {
    const items = buildCalendarItems(
      project({ location: 'Hall B', venue: { name: 'VIT', address: 'VIT, Vellore' }, description: 'é'.repeat(90) }),
      orders, crew, 'all',
    );
    const ics = buildIcsFile(items, new Date('2027-01-01T10:00:00.000Z'));
    expect(ics).toContain('DTSTART;VALUE=DATE:20270126\r\nDTEND;VALUE=DATE:20270127\r\n');
    expect(ics).toContain('DTSTAMP:20270101T100000Z');
    expect(ics).toContain('LOCATION:Hall B\\, VIT\\, Vellore');
    expect(ics.replaceAll('\r\n ', '')).toContain('Book\\; the\\, hall');
    for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    const link = new URL(googleCalendarLink(items[0]));
    expect(link.searchParams.get('dates')).toBe('20270126/20270127');
    expect(link.searchParams.get('location')).toBe('Hall B, VIT, Vellore');
  });
});

describe('Google Calendar connection', () => {
  const CLIENT = '123-abc.apps.googleusercontent.com';
  const TOKEN = 'secret-access-token';
  const revoke = vi.fn();

  /** Stands in for Google's sign-in script. */
  function fakeGoogle(response: object | 'closed' = { access_token: TOKEN, expires_in: 3600 }, granted = true) {
    revoke.mockClear();
    (window as unknown as Record<string, unknown>).google = {
      accounts: {
        oauth2: {
          initTokenClient: (config: { scope: string; callback: (r: object) => void; error_callback: (e: object) => void }) => ({
            requestAccessToken: () => {
              expect(config.scope).toBe(CALENDAR_SCOPES.join(' '));
              if (response === 'closed') config.error_callback({ type: 'popup_closed' });
              else config.callback(response);
            },
          }),
          hasGrantedAllScopes: () => granted,
          revoke,
        },
      },
    };
  }

  /** A small calendar that behaves like Google's, including 409 for ids it has seen before. */
  function fakeCalendar() {
    const events = new Map<string, Record<string, unknown> & { status: string }>();
    const spy = mockFetch((url, init) => {
      const id = new URL(url).pathname.split('/events/')[1];
      if (init.method === 'POST') {
        const body = JSON.parse(String(init.body));
        if (events.has(body.id)) return json({}, 409);
        events.set(body.id, body);
        return json(body);
      }
      if (init.method === 'PATCH') {
        events.set(id, { ...events.get(id), ...JSON.parse(String(init.body)) });
        return json(events.get(id));
      }
      if (init.method === 'DELETE') {
        events.set(id, { ...events.get(id), status: 'cancelled' });
        return new Response(null, { status: 204 });
      }
      return json({ items: [...events.values()].filter((e) => e.status !== 'cancelled') });
    });
    return { events, spy, live: () => [...events.values()].filter((e) => e.status !== 'cancelled') };
  }

  beforeEach(() => vi.stubEnv('VITE_GOOGLE_CLIENT_ID', CLIENT));
  afterEach(() => {
    useCalendarStore.getState().disconnect();
    delete (window as unknown as Record<string, unknown>).google;
    vi.unstubAllEnvs();
  });

  it('accepts only a public client ID, never a secret', () => {
    expect(getGoogleClientId(CLIENT)).toBe(CLIENT);
    for (const value of ['', null, 'GOCSPX-secret', '{"client_secret":"x"}']) {
      expect(getGoogleClientId(value)).toBeNull();
    }
  });

  it('adds once, updates changes, removes finished orders and never duplicates', async () => {
    fakeGoogle();
    const calendar = fakeCalendar();
    await signInToGoogle();
    const items = (orders: Order[]) => buildCalendarItems(project(), orders, [], 'all');
    const send = (orders: Order[]) => sendToGoogleCalendar('me@x.com', 'proj-1', items(orders));
    const both = [order('a', '2027-01-20'), order('b', '2027-01-21')];

    expect(await send(both)).toEqual({ created: 4, updated: 0, unchanged: 0, removed: 0 });
    expect(await send(both)).toEqual({ created: 0, updated: 0, unchanged: 4, removed: 0 });
    expect(await send([order('a', '2027-01-22')])).toEqual({ created: 0, updated: 1, unchanged: 2, removed: 1 });
    expect(calendar.live()).toHaveLength(3);
    // The removed one comes back under the same id instead of failing or doubling
    expect(await send(both)).toMatchObject({ created: 1, updated: 1 });
    expect(calendar.live()).toHaveLength(4);
    expect(String(calendar.spy.mock.calls[0][0])).toContain('privateExtendedProperty=orderupProject%3Dproj-1');
  });

  it('keeps the token out of storage, the store and exports, and revokes it on disconnect', async () => {
    fakeGoogle();
    mockFetch(() => json({ items: [{ id: 'other', summary: 'Club' }, { id: 'me@x.com', summary: 'Me', primary: true }] }));
    expect(await useCalendarStore.getState().connect()).toBe(true);
    const state = useCalendarStore.getState();
    expect(state).toMatchObject({ status: 'connected', calendarId: 'me@x.com' });
    expect(JSON.stringify(state)).not.toContain(TOKEN);
    expect(JSON.stringify({ ...window.localStorage })).not.toContain(TOKEN);
    expect(JSON.stringify({ ...window.sessionStorage })).not.toContain(TOKEN);
    state.disconnect();
    expect(revoke).toHaveBeenCalledWith(TOKEN);
    expect(useCalendarStore.getState()).toMatchObject({ status: 'disconnected', calendars: [] });
    await expect(listOwnedCalendars()).rejects.toMatchObject({ code: 'expired' });
  });

  it('stays disconnected when sign-in is closed, refused or only partly allowed', async () => {
    const connect = async () => {
      await useCalendarStore.getState().connect();
      return useCalendarStore.getState();
    };
    fakeGoogle('closed');
    expect(await connect()).toMatchObject({ status: 'disconnected', error: expect.stringContaining('closed') });
    fakeGoogle({ error: 'access_denied' });
    expect((await connect()).status).toBe('disconnected');
    fakeGoogle(undefined, false);
    expect((await connect()).error).toMatch(/both calendar permissions/);
    expect(revoke).toHaveBeenCalledWith(TOKEN);
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '');
    expect((await connect()).error).toMatch(/not been set up/);
  });

  it('asks to reconnect when Google ends the session, and stays connected through a hiccup', async () => {
    fakeGoogle();
    mockFetch(() => json({ items: [{ id: 'me@x.com', summary: 'Me' }] }));
    const store = () => useCalendarStore.getState();
    await store().connect();
    mockFetch(offline);
    expect(await store().send('proj-1', [])).toBeNull();
    expect(store()).toMatchObject({ status: 'connected', error: expect.stringContaining('could not be reached') });
    mockFetch(() => json({}, 401));
    expect(await store().send('proj-1', [])).toBeNull();
    expect(store()).toMatchObject({ status: 'disconnected', error: expect.stringContaining('Connect again') });
    expect(await store().send('proj-1', [])).toBeNull();
    disconnectGoogle();
  });
});
