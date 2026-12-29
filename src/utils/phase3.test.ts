import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CrewMember, Order, Project } from '@/types';
import { calculateProjectReadiness } from '@/utils/intelligence';
import { computeWorkspaceAnalytics } from '@/utils/analytics';
import { parseConversationToOrders } from '@/utils/messageDecoder';
import {
  clearWeatherCache,
  fetchEventWeather,
  interpretWeatherCode,
} from '@/services/weatherService';
import {
  buildWorkspaceExportJson,
  parseAndValidateImportJson,
} from '@/utils/exportImport';
import { createDemoKitchenData } from '@/data/demoWorkspaceData';
import { addDaysToIsoDate } from '@/utils/dateUtils';

const TODAY = '2026-12-29';

const TEST_PROJECT: Project = {
  id: 'p1',
  name: "TechFest '26",
  description: 'Annual fest',
  category: 'Fest',
  status: 'active',
  startDate: '2026-12-01',
  deadline: '2027-01-05',
  location: 'Vellore',
  isOutdoorEvent: true,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
};

const TEST_CREW: CrewMember[] = [
  {
    id: 'c1',
    name: 'Rahul Sharma',
    role: 'Logistics',
    specialty: 'Venues',
    skills: ['Venue', 'AV'],
    description: 'Handles bookings',
    createdAt: '2026-12-01T10:00:00Z',
  },
  {
    id: 'c2',
    name: 'Meera Rao',
    role: 'Design Lead',
    specialty: 'Posters',
    skills: ['Design', 'Posters'],
    description: 'Handles graphics',
    createdAt: '2026-12-01T10:00:00Z',
  },
];

describe('Kitchen Intelligence Readiness', () => {
  it('handles empty orders with LIMITED DATA instead of misleading 100%', () => {
    const report = calculateProjectReadiness(TEST_PROJECT, [], TEST_CREW, TODAY);
    expect(report.insufficientData).toBe(true);
    expect(report.status).toBe('LIMITED DATA');
    expect(report.score).toBe(0);
  });

  it('returns READY (80-100) when all orders are served', () => {
    const orders: Order[] = [
      {
        id: 'o1',
        ticketNumber: 'ORD-101',
        title: 'Book hall',
        description: '',
        projectId: 'p1',
        assigneeId: 'c1',
        status: 'served',
        priority: 'high',
        dueDate: '2027-01-02',
        createdAt: '2026-12-10T10:00:00Z',
        updatedAt: '2026-12-12T10:00:00Z',
      },
    ];
    const report = calculateProjectReadiness(TEST_PROJECT, orders, TEST_CREW, TODAY);
    expect(report.score).toBeGreaterThanOrEqual(80);
    expect(report.status).toBe('READY');
  });

  it('penalizes overdue and urgent unfinished orders and generates actionable insights', () => {
    const orders: Order[] = [
      {
        id: 'o1',
        ticketNumber: 'ORD-101',
        title: 'Confirm auditorium',
        description: '',
        projectId: 'p1',
        assigneeId: null,
        status: 'todo',
        priority: 'urgent',
        dueDate: '2026-12-27', // overdue
        createdAt: '2026-12-10T10:00:00Z',
        updatedAt: '2026-12-10T10:00:00Z',
      },
      {
        id: 'o2',
        ticketNumber: 'ORD-102',
        title: 'Print badges',
        description: '',
        projectId: 'p1',
        assigneeId: null,
        status: 'todo',
        priority: 'urgent',
        dueDate: '2026-12-26', // overdue
        createdAt: '2026-12-10T10:00:00Z',
        updatedAt: '2026-12-10T10:00:00Z',
      },
    ];
    const report = calculateProjectReadiness(TEST_PROJECT, orders, TEST_CREW, TODAY);
    expect(report.score).toBeLessThan(50);
    expect(report.status).toBe('AT RISK');
    expect(report.insights.some((i) => i.id === 'overdue-orders')).toBe(true);
    expect(report.insights.some((i) => i.id === 'unassigned-orders')).toBe(true);
  });
});

describe('Open-Meteo Weather Service', () => {
  beforeEach(() => {
    clearWeatherCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('interprets WMO weather codes into advisory levels', () => {
    expect(interpretWeatherCode(0).advisory).toBe('favourable');
    expect(interpretWeatherCode(53).advisory).toBe('attention');
    expect(interpretWeatherCode(95).advisory).toBe('unfavourable');
  });

  it('returns empty_location or unsupported_date without calling fetch', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const emptyRes = await fetchEventWeather({
      location: '',
      eventDate: addDaysToIsoDate(3),
    });
    expect(emptyRes.status).toBe('empty_location');

    const farRes = await fetchEventWeather({
      location: 'Vellore',
      eventDate: addDaysToIsoDate(30),
    });
    expect(farRes.status).toBe('unsupported_date');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('parses geocoding + forecast responses and handles API failure gracefully', async () => {
    const targetDate = addDaysToIsoDate(2);
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            results: [{ name: 'Vellore', country: 'India', latitude: 12.92, longitude: 79.13 }],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            daily: {
              time: [targetDate],
              weather_code: [2],
              temperature_2m_max: [31.4],
              temperature_2m_min: [21.8],
              precipitation_probability_max: [15],
            },
          }),
          { status: 200 },
        ),
      );

    const okRes = await fetchEventWeather({
      location: 'Vellore',
      eventDate: targetDate,
    });
    expect(okRes.status).toBe('ok');
    if (okRes.status === 'ok') {
      expect(okRes.forecast.condition).toBe('Partly cloudy');
      expect(okRes.forecast.tempMaxC).toBe(31.4);
      expect(okRes.forecast.precipitationProbability).toBe(15);
    }

    clearWeatherCache();
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Network down'));
    const errRes = await fetchEventWeather({
      location: 'Vellore',
      eventDate: targetDate,
    });
    expect(errRes.status).toBe('api_error');
  });
});

describe('Message Decoder Parser', () => {
  it('extracts explicit tasks, assignees, deadlines, and priority without inventing missing assignees', () => {
    const refDate = new Date(2026, 11, 29); // Tue Dec 29, 2026
    const input =
      'Guys, TechFest is next Friday. Rahul, please confirm the auditorium booking by tomorrow. Meera, finish the registration poster by Wednesday. The sponsor reel is urgent, someone needs to take that up.';

    const results = parseConversationToOrders(input, TEST_CREW, [TEST_PROJECT], refDate);
    expect(results.length).toBe(3);

    expect(results[0].assigneeId).toBe('c1');
    expect(results[0].dueDate).toBe('2026-12-30');
    expect(results[0].confidence).toBe('high');

    expect(results[1].assigneeId).toBe('c2');
    expect(results[1].dueDate).toBe('2026-12-30');

    // "someone needs to take that up" must NOT invent an assignee
    expect(results[2].assigneeId).toBeNull();
    expect(results[2].priority).toBe('urgent');
  });

  it('returns empty array for empty or non-task chatter', () => {
    expect(parseConversationToOrders('', TEST_CREW, [TEST_PROJECT])).toEqual([]);
    expect(parseConversationToOrders('Hey everyone, thanks!', TEST_CREW, [TEST_PROJECT])).toEqual(
      [],
    );
  });
});

describe('Workspace Analytics & Export/Import', () => {
  it('computes status, priority, project, and crew distributions from real orders', () => {
    const demo = createDemoKitchenData();
    const analytics = computeWorkspaceAnalytics(demo.orders, demo.projects, demo.crew);
    expect(analytics.totalOrders).toBe(demo.orders.length);
    expect(analytics.byStatus.reduce((sum, s) => sum + s.count, 0)).toBe(demo.orders.length);
    expect(analytics.byPriority.reduce((sum, p) => sum + p.count, 0)).toBe(demo.orders.length);

    const empty = computeWorkspaceAnalytics([], [], []);
    expect(empty.totalOrders).toBe(0);
    expect(empty.byStatus.every((s) => s.percentage === 0)).toBe(true);
  });

  it('exports valid JSON and rejects malformed or broken-reference imports', () => {
    const demo = createDemoKitchenData();
    const json = buildWorkspaceExportJson(demo);
    const valid = parseAndValidateImportJson(json);
    expect(valid.ok).toBe(true);

    expect(parseAndValidateImportJson('{bad-json').ok).toBe(false);

    const brokenRef = {
      ...demo,
      orders: [{ ...demo.orders[0], projectId: 'missing-proj' }],
    };
    const brokenRes = parseAndValidateImportJson(JSON.stringify(brokenRef));
    expect(brokenRes.ok).toBe(false);

    const futureVersion = { ...demo, version: 99 };
    const versionRes = parseAndValidateImportJson(JSON.stringify(futureVersion));
    expect(versionRes.ok).toBe(false);
  });
});
