import { z } from 'zod';
import type { ProjectVenue } from '@/types';
import { fetchWithTimeout, readCache, writeCache } from '@/utils/http';

/**
 * Venue search on OpenStreetMap's public Nominatim server. Its usage policy allows one request a
 * second, asks for caching and attribution, and forbids search-as-you-type, so a search only runs
 * when the user presses the button. https://operations.osmfoundation.org/policies/nominatim/
 */
const API = 'https://nominatim.openstreetmap.org/search';
export const VENUE_CACHE_KEY = 'orderup-venue-cache';
const LAST_REQUEST_KEY = 'orderup-venue-last-request';
const MIN_GAP_MS = 1100;
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const CACHE_LIMIT = 40;

export const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';

export interface VenueResult extends ProjectVenue {
  latitude: number;
  longitude: number;
}

export type VenueSearchResult =
  | { status: 'ok'; venues: VenueResult[] }
  | { status: 'too_short' }
  | { status: 'none' }
  | { status: 'busy' }
  | { status: 'error' };

const placeSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  name: z.string().nullish(),
  display_name: z.string().min(1),
  osm_type: z.enum(['node', 'way', 'relation']).optional().catch(undefined),
  osm_id: z.number().int().positive().optional().catch(undefined),
});
const cacheSchema = z.record(
  z.object({
    savedAt: z.number(),
    venues: z.array(
      z.object({
        name: z.string(),
        address: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        osmType: z.enum(['node', 'way', 'relation']).optional(),
        osmId: z.number().optional(),
      }),
    ),
  }),
);

/** Unreadable places are skipped; a reply that is not a list at all is an error. */
export function parseVenues(payload: unknown): VenueResult[] {
  return z
    .array(z.unknown())
    .parse(payload)
    .flatMap((item) => {
      const place = placeSchema.safeParse(item);
      if (!place.success) return [];
      const { lat, lon, name, display_name: address, osm_type, osm_id } = place.data;
      return {
        name: name?.trim() || address.split(',')[0].trim(),
        address,
        latitude: lat,
        longitude: lon,
        osmType: osm_type,
        osmId: osm_id,
      };
    });
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let queue: Promise<unknown> = Promise.resolve();

/** Requests go out one at a time and at least a second apart, across tabs as well. */
function takeTurn<T>(run: () => Promise<T>): Promise<T> {
  const turn = queue.then(async () => {
    const last = Number(readCache(LAST_REQUEST_KEY)) || 0;
    const since = Date.now() - last;
    if (since >= 0 && since < MIN_GAP_MS) await wait(MIN_GAP_MS - since);
    writeCache(LAST_REQUEST_KEY, Date.now());
    return run();
  });
  queue = turn.catch(() => undefined);
  return turn;
}

export async function searchVenues(query: string): Promise<VenueSearchResult> {
  const text = query.trim().replace(/\s+/g, ' ');
  if (text.length < 3) return { status: 'too_short' };

  const key = text.toLowerCase();
  const parsedCache = cacheSchema.safeParse(readCache(VENUE_CACHE_KEY));
  const cache = parsedCache.success ? parsedCache.data : {};
  const hit = cache[key];
  if (hit && Date.now() - hit.savedAt < CACHE_TTL_MS) {
    return hit.venues.length > 0 ? { status: 'ok', venues: hit.venues } : { status: 'none' };
  }

  try {
    const params = new URLSearchParams({
      q: text,
      format: 'jsonv2',
      limit: '5',
      'accept-language': 'en',
    });
    const response = await takeTurn(() => fetchWithTimeout(`${API}?${params}`));
    if (response.status === 429 || response.status === 403) return { status: 'busy' };
    if (!response.ok) return { status: 'error' };

    const venues = parseVenues(await response.json());
    const kept = Object.entries({ ...cache, [key]: { savedAt: Date.now(), venues } })
      .sort(([, a], [, b]) => b.savedAt - a.savedAt)
      .slice(0, CACHE_LIMIT);
    writeCache(VENUE_CACHE_KEY, Object.fromEntries(kept));
    return venues.length > 0 ? { status: 'ok', venues } : { status: 'none' };
  } catch {
    return { status: 'error' };
  }
}

/** OpenStreetMap's own embeddable map, with a pin on the venue. */
export function mapEmbedUrl(latitude: number, longitude: number): string {
  const box = [longitude - 0.006, latitude - 0.0035, longitude + 0.006, latitude + 0.0035];
  const params = new URLSearchParams({
    bbox: box.map((value) => value.toFixed(5)).join(','),
    layer: 'mapnik',
    marker: `${latitude},${longitude}`,
  });
  return `https://www.openstreetmap.org/export/embed.html?${params}`;
}

export function mapLinkUrl(latitude: number, longitude: number): string {
  return `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`;
}
