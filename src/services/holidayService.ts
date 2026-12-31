import { z } from 'zod';
import { fetchWithTimeout, readCache, writeCache } from '@/utils/http';
import { isValidIsoDate } from '@/utils/dateUtils';

/** TurnShift's free public API: no key, and open to browsers. https://turnshift.app/docs/public-api */
const API = 'https://turnshift.app/api/v1/free/holidays';
export const HOLIDAY_SOURCE_URL = 'https://turnshift.app/tools/holidays';
export const HOLIDAY_CACHE_KEY = 'orderup-turnshift-holidays';
/** Held answers from the previous service, which had nothing for India. */
const OLD_CACHE_KEY = 'orderup-holiday-cache';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 12;
export const DEFAULT_HOLIDAY_COUNTRY = 'IN';

export interface PublicHoliday {
  date: string;
  name: string;
  /** Observed everywhere in the chosen place. False when only some of a country's states keep it. */
  nationwide: boolean;
  /** The date can still move, like a festival set by the moon. */
  tentative?: boolean;
}

export type HolidayResult =
  | { status: 'ok'; holidays: PublicHoliday[]; stale: boolean }
  /** The service answered, but holds nothing for this place and year. */
  | { status: 'no_data' }
  | { status: 'error' };

export interface HolidayPlace {
  code: string;
  name: string;
}
export interface HolidayCountry extends HolidayPlace {
  regions: HolidayPlace[];
}

const replySchema = z.object({
  holidays: z.array(
    z.object({
      date: z.string().refine(isValidIsoDate),
      name: z.object({ en: z.string().min(1) }),
      regions: z.array(z.string()).optional(),
      toBeConfirmed: z.boolean().optional(),
    }),
  ),
});
const cacheSchema = z.record(
  z.object({
    savedAt: z.number(),
    holidays: z.array(
      z.object({
        date: z.string(),
        name: z.string(),
        nationwide: z.boolean(),
        tentative: z.boolean().optional(),
      }),
    ),
  }),
);
const placeSchema = z.object({ code: z.string(), name: z.string() });
const countryListSchema = z.object({
  countries: z.array(placeSchema.extend({ regions: z.array(placeSchema).default([]) })),
});

/** `place` is a country ("IN") or one of its states ("IN-TN"). */
export function parseHolidays(payload: unknown, place: string): PublicHoliday[] {
  // Asked about one state, the service only lists days that state observes
  const isRegion = place.includes('-');
  return replySchema
    .parse(payload)
    .holidays.map(({ date, name, regions, toBeConfirmed }) => ({
      date,
      name: name.en,
      nationwide: isRegion || !regions || regions.length === 0,
      ...(toBeConfirmed ? { tentative: true } : {}),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function readHolidayCache() {
  const parsed = cacheSchema.safeParse(readCache(HOLIDAY_CACHE_KEY));
  return parsed.success ? parsed.data : {};
}

function saveToCache(key: string, holidays: PublicHoliday[]) {
  const entries = Object.entries({ ...readHolidayCache(), [key]: { savedAt: Date.now(), holidays } })
    .sort(([, a], [, b]) => b.savedAt - a.savedAt)
    .slice(0, CACHE_MAX_ENTRIES);
  writeCache(HOLIDAY_CACHE_KEY, Object.fromEntries(entries));
  try {
    window.localStorage.removeItem(OLD_CACHE_KEY);
  } catch {
    // Storage blocked: nothing was saved there either
  }
}

export async function fetchHolidays(
  place: string,
  year: number,
  options: { force?: boolean } = {},
): Promise<HolidayResult> {
  const key = `${place}:${year}`;
  const cached = readHolidayCache()[key];
  if (cached && !options.force && Date.now() - cached.savedAt < CACHE_TTL_MS) {
    return { status: 'ok', holidays: cached.holidays, stale: false };
  }

  const query = new URLSearchParams({ country: place.slice(0, 2), year: String(year) });
  if (place.includes('-')) query.set('region', place);
  try {
    const response = await fetchWithTimeout(`${API}?${query}`);
    // How the service says it does not cover this country, state or year
    if (response.status === 400) return { status: 'no_data' };
    if (!response.ok) throw new Error(`status ${response.status}`);
    const holidays = parseHolidays(await response.json(), place);
    if (holidays.length === 0) return { status: 'no_data' };
    saveToCache(key, holidays);
    return { status: 'ok', holidays, stale: false };
  } catch {
    // An old real answer beats none, as long as the page says it is old
    if (cached) return { status: 'ok', holidays: cached.holidays, stale: true };
    return { status: 'error' };
  }
}

export async function fetchHolidayCountries(): Promise<HolidayCountry[]> {
  const response = await fetchWithTimeout(`${API}/countries`);
  if (!response.ok) throw new Error(`status ${response.status}`);
  return countryListSchema.parse(await response.json()).countries;
}

export function countryName(code: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}
