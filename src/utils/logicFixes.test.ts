import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CrewMember, Project } from '@/types';
import { clearWeatherCache, fetchEventWeather } from '@/services/weatherService';
import { useKitchenStore } from '@/store/useKitchenStore';
import { addDaysToIsoDate } from '@/utils/dateUtils';
import { parseConversationToOrders } from '@/utils/messageDecoder';
import { recommendChefsForOrder } from '@/utils/smartAssignment';

function chef(id: string, name: string, skills: string[] = [], specialty = ''): CrewMember {
  return {
    id,
    name,
    role: '',
    specialty,
    skills,
    description: '',
    createdAt: '2026-12-01T10:00:00Z',
  };
}

function project(id: string, name: string): Project {
  return {
    id,
    name,
    description: '',
    category: 'Event',
    status: 'active',
    startDate: '2026-12-01',
    deadline: '2027-01-15',
    isOutdoorEvent: false,
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
  };
}

describe('Weather coordinates follow the project location', () => {
  const eventDate = addDaysToIsoDate(2);
  const PLACES: Record<string, { latitude: number; longitude: number }> = {
    Vellore: { latitude: 12.9, longitude: 79.1 },
    Mumbai: { latitude: 19.1, longitude: 72.9 },
  };
  let requests: string[];

  beforeEach(() => {
    window.localStorage.clear();
    clearWeatherCache();
    useKitchenStore.getState().resetDemoData();
    requests = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = new URL(String(input));
      requests.push(url.hostname);
      const name = url.searchParams.get('name');
      const place = name ? PLACES[name] : undefined;
      const body = name
        ? { results: place ? [{ name, country: 'India', ...place }] : [] }
        : {
            daily: {
              time: [eventDate],
              weather_code: [0],
              temperature_2m_max: [Number(url.searchParams.get('latitude'))],
              temperature_2m_min: [10],
              precipitation_probability_max: [0],
            },
          };
      return new Response(JSON.stringify(body), { status: 200 });
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const current = () => useKitchenStore.getState().projects[0];
  const update = (changes: Parameters<ReturnType<typeof useKitchenStore.getState>['updateProject']>[1]) =>
    useKitchenStore.getState().updateProject(current().id, changes);
  const forecast = () => {
    const { location, latitude, longitude } = current();
    return fetchEventWeather({ location, latitude, longitude, eventDate });
  };

  it('looks up the new city after the location changes', async () => {
    update({ location: 'Vellore' });
    update({ latitude: 12.9, longitude: 79.1 });
    expect(await forecast()).toMatchObject({ status: 'ok', forecast: { latitude: 12.9 } });

    update({ location: 'Mumbai' });
    expect(current().latitude).toBeUndefined();
    expect(current().longitude).toBeUndefined();
    expect(await forecast()).toMatchObject({
      status: 'ok',
      forecast: { latitude: 19.1, longitude: 72.9, tempMaxC: 19.1, locationLabel: 'Mumbai, India' },
    });
  });

  it('never falls back to the previous forecast when the new location is unknown', async () => {
    update({ location: 'Vellore' });
    update({ latitude: 12.9, longitude: 79.1 });
    await forecast();

    update({ location: 'Nowhereville' });
    expect((await forecast()).status).toBe('invalid_location');
  });

  it('keeps coordinates and cached forecasts when the location is unchanged', async () => {
    update({ location: 'Vellore' });
    update({ latitude: 12.9, longitude: 79.1 });
    await forecast();

    update({ name: 'Renamed Fest', location: ' vellore ' });
    expect(current()).toMatchObject({ latitude: 12.9, longitude: 79.1 });
    await forecast();
    expect(requests).toEqual(['api.open-meteo.com']);
  });
});

describe('Decoder separates sender from assignee', () => {
  const crew = [
    chef('meera', 'Meera Rao'),
    chef('rahul', 'Rahul Sharma'),
    chef('karthik', 'Karthik Menon'),
  ];
  const decode = (text: string, members = crew) =>
    parseConversationToOrders(text, members, [], new Date(2026, 11, 29))[0];

  it.each([
    ['Meera: Rahul please confirm the venue by Friday', 'rahul'],
    ['[10:14] Meera Rao: Rahul, please confirm the venue', 'rahul'],
    ['28/12/26, 10:14 PM - Meera Rao: @Karthik book the hall', 'karthik'],
    ['Rahul: can Meera design the poster by Friday?', 'meera'],
    ['Rahul: please confirm the venue, Karthik.', 'karthik'],
    ['Karthik needs to book the auditorium', 'karthik'],
    ['Poster draft assigned to Meera Rao', 'meera'],
    ['Meera: Rahul, please call Karthik about the AV rig', 'rahul'],
  ])('%s → %s', (text, expected) => {
    expect(decode(text).assigneeId).toBe(expected);
  });

  it.each([
    ['Meera: please confirm the venue by Friday'],
    ['Meera: I need to book the hall by Friday'],
    ['Please call Rahul about the venue by Friday'],
    ['Send the poster to Meera by Friday'],
    ['Check if Rahul will come by Friday'],
    ['Arjun and Rahul please book the hall by Friday'],
  ])('leaves "%s" unassigned and below high confidence', (text) => {
    const result = decode(text);
    expect(result.assigneeId).toBeNull();
    expect(result.confidence).not.toBe('high');
  });

  it('marks several possible owners as low confidence', () => {
    for (const text of [
      'Rahul and Meera, please print the badges by Friday',
      'Rahul, Meera please print the badges by Friday',
    ]) {
      expect(decode(text)).toMatchObject({ assigneeId: null, confidence: 'low' });
    }
    const twoRahuls = [...crew, chef('rahul-2', 'Rahul Verma')];
    expect(decode('Rahul, please book the hall', twoRahuls)).toMatchObject({
      assigneeId: null,
      confidence: 'low',
    });
    expect(decode('Rahul Verma, please book the hall', twoRahuls).assigneeId).toBe('rahul-2');
  });

  it('keeps the request in the title and does not read timestamps as deadlines', () => {
    expect(decode('Meera: Rahul please confirm the venue by Friday').title).toBe(
      'Confirm the venue',
    );
    expect(decode('Please book these: hall and projector').title).toBe(
      'Book these: hall and projector',
    );
    expect(decode('[2026-12-01 10:14] Meera: please book the hall').dueDate).toBeNull();
  });
});

describe('Decoder only links projects that are really mentioned', () => {
  const projects = [
    project('fest', "TechFest '26"),
    project('drive', 'Recruitment Drive'),
    project('sprint', 'Design Sprint'),
    project('annual', 'Annual Meetup'),
  ];
  const decodeProject = (text: string) => parseConversationToOrders(text, [], projects)[0].projectId;

  it.each([
    ["Please print badges for TechFest '26", 'fest'],
    ['Please print badges for techfest', 'fest'],
    ['Please share the recruitment form', 'drive'],
    ['Please book a room for the Design Sprint', 'sprint'],
    ['Please buy some snacks', null],
    ['Please design a poster', null],
    ['Please send the annual report', null],
    ['Please share the TechFest and Recruitment forms', null],
  ])('%s → %s', (text, expected) => {
    expect(decodeProject(text)).toBe(expected);
  });
});

describe('Smart assignment matches whole words', () => {
  const recommend = (title: string, member: CrewMember) =>
    recommendChefsForOrder(
      { title, description: '', priority: 'medium', dueDate: null },
      [member],
      [],
      '2026-12-29',
    )[0];
  const isMatch = (title: string, skill: string) => {
    const { score, reasons } = recommend(title, chef('c', 'Karthik Menon', [skill]));
    const relevant = /Relevant/.test(reasons.join(' '));
    expect(score).toBe(relevant ? 124 : 100);
    return relevant;
  };

  it.each([
    ['We have snacks to buy', 'AV', false],
    ['Navigate visitors to the hall', 'AV', false],
    ['Record audience reaction', 'React', false],
    ['Reactivate the old account', 'React', false],
    ['Plan public transport and speaking slots', 'Public Speaking', false],
    ['Set up the AV rig', 'AV', true],
    ['Check (av), lights & sound', 'AV', true],
    ['Build the REACT portal.', 'React', true],
    ['Coach the public-speaking team', 'Public Speaking', true],
    ['Print two posters', 'Poster', true],
    ['Review the C++ workshop kit', 'C++', true],
  ])('"%s" with skill "%s" → %s', (title, skill, expected) => {
    expect(isMatch(title, skill)).toBe(expected);
  });

  it('ignores joining words in roles and specialties', () => {
    const member = chef('c', 'Neha Verma', [], 'Hospitality and Travel');
    expect(recommend('Tables and chairs', member).score).toBe(100);
    expect(recommend('Arrange travel', member).score).toBe(110);
  });
});
