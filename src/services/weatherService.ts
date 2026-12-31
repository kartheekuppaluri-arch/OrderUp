import { addDaysToIsoDate, getTodayIsoDate } from '@/utils/dateUtils';

export type WeatherAdvisoryLevel = 'favourable' | 'attention' | 'unfavourable';

export interface GeocodedLocation {
  name: string;
  country?: string;
  latitude: number;
  longitude: number;
}

export interface EventWeatherForecast {
  date: string;
  locationLabel: string;
  latitude: number;
  longitude: number;
  weatherCode: number;
  condition: string;
  advisory: WeatherAdvisoryLevel;
  advisoryNote: string;
  tempMaxC: number;
  tempMinC: number;
  precipitationProbability: number | null;
}

export type WeatherFetchResult =
  | { status: 'ok'; forecast: EventWeatherForecast }
  | { status: 'empty_location' }
  | { status: 'unsupported_date'; reason: string }
  | { status: 'invalid_location'; reason: string }
  | { status: 'no_forecast'; reason: string }
  | { status: 'api_error'; reason: string };

const GEOCODE_CACHE = new Map<string, GeocodedLocation>();
const FORECAST_CACHE = new Map<string, { timestamp: number; data: EventWeatherForecast }>();
const FORECAST_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_FORECAST_DAYS = 15; // Open-Meteo supports up to 16 days (today + 15)

export function interpretWeatherCode(code: number): {
  condition: string;
  advisory: WeatherAdvisoryLevel;
  advisoryNote: string;
} {
  if (code === 0) {
    return {
      condition: 'Clear sky',
      advisory: 'favourable',
      advisoryNote: 'Clear conditions expected for outdoor setup.',
    };
  }
  if (code >= 1 && code <= 3) {
    return {
      condition: code === 1 ? 'Mainly clear' : code === 2 ? 'Partly cloudy' : 'Overcast',
      advisory: 'favourable',
      advisoryNote: 'Generally suitable for outdoor activities.',
    };
  }
  if (code === 45 || code === 48) {
    return {
      condition: 'Foggy',
      advisory: 'attention',
      advisoryNote: 'Reduced visibility early in the day; plan signage accordingly.',
    };
  }
  if ((code >= 51 && code <= 57) || code === 80) {
    return {
      condition: 'Light drizzle / showers',
      advisory: 'attention',
      advisoryNote: 'Keep tarps or indoor backup space ready for equipment.',
    };
  }
  if ((code >= 61 && code <= 67) || (code >= 81 && code <= 82)) {
    return {
      condition: 'Rain / heavy showers',
      advisory: 'unfavourable',
      advisoryNote: 'Outdoor setup at risk—prepare covered tents or an indoor backup.',
    };
  }
  if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) {
    return {
      condition: 'Snowfall',
      advisory: 'unfavourable',
      advisoryNote: 'Wintry conditions expected; consider moving indoors.',
    };
  }
  if (code >= 95) {
    return {
      condition: 'Thunderstorm',
      advisory: 'unfavourable',
      advisoryNote: 'Severe weather risk—avoid outdoor electrical/AV rigs.',
    };
  }
  return {
    condition: 'Variable conditions',
    advisory: 'attention',
    advisoryNote: 'Monitor forecast closer to event day.',
  };
}

export function isDateWithinForecastHorizon(
  targetDate: string,
  todayIso: string = getTodayIsoDate(),
): { supported: boolean; reason?: string } {
  if (!targetDate) {
    return { supported: false, reason: 'Project has no target event date.' };
  }
  if (targetDate < todayIso) {
    return {
      supported: false,
      reason: 'Event date is in the past; historical weather is not shown as a forecast.',
    };
  }
  const maxDate = addDaysToIsoDate(MAX_FORECAST_DAYS);
  if (targetDate > maxDate) {
    return {
      supported: false,
      reason: `Forecasts are available up to ${MAX_FORECAST_DAYS} days ahead. Check back closer to ${targetDate}.`,
    };
  }
  return { supported: true };
}

export function clearWeatherCache(): void {
  GEOCODE_CACHE.clear();
  FORECAST_CACHE.clear();
}

export async function geocodeLocation(
  locationQuery: string,
  signal?: AbortSignal,
): Promise<GeocodedLocation | null> {
  const normalized = locationQuery.trim().toLowerCase();
  if (!normalized) return null;

  const cached = GEOCODE_CACHE.get(normalized);
  if (cached) return cached;

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    locationQuery.trim(),
  )}&count=1&language=en&format=json`;

  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Geocoding failed (${response.status})`);
  }

  const data = (await response.json()) as {
    results?: Array<{
      name: string;
      country?: string;
      latitude: number;
      longitude: number;
    }>;
  };

  const first = data.results?.[0];
  if (!first) return null;

  const resolved: GeocodedLocation = {
    name: first.name,
    country: first.country,
    latitude: first.latitude,
    longitude: first.longitude,
  };
  GEOCODE_CACHE.set(normalized, resolved);
  return resolved;
}

export async function fetchEventWeather(params: {
  location?: string;
  latitude?: number;
  longitude?: number;
  eventDate: string;
  signal?: AbortSignal;
  todayIso?: string;
}): Promise<WeatherFetchResult> {
  const horizon = isDateWithinForecastHorizon(params.eventDate, params.todayIso);
  if (!horizon.supported) {
    return {
      status: 'unsupported_date',
      reason: horizon.reason ?? 'Forecast unavailable for this date.',
    };
  }

  let lat = params.latitude;
  let lon = params.longitude;
  let locationLabel = params.location?.trim() ?? '';

  if (lat === undefined || lon === undefined) {
    if (!locationLabel) {
      return { status: 'empty_location' };
    }
    try {
      const geo = await geocodeLocation(locationLabel, params.signal);
      if (!geo) {
        return {
          status: 'invalid_location',
          reason: `Could not find coordinates for "${locationLabel}". Try a city or campus town name.`,
        };
      }
      lat = geo.latitude;
      lon = geo.longitude;
      locationLabel = geo.country ? `${geo.name}, ${geo.country}` : geo.name;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      return {
        status: 'api_error',
        reason: 'Unable to reach Open-Meteo geocoding service right now.',
      };
    }
  }

  const cacheKey = `${lat.toFixed(2)},${lon.toFixed(2)}:${params.eventDate}`;
  const cached = FORECAST_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < FORECAST_TTL_MS) {
    // Two projects can share a spot under different names
    return {
      status: 'ok',
      forecast: { ...cached.data, locationLabel: locationLabel || cached.data.locationLabel },
    };
  }

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=16`;
    const response = await fetch(url, { signal: params.signal });
    if (!response.ok) {
      return {
        status: 'api_error',
        reason: `Open-Meteo forecast returned status ${response.status}.`,
      };
    }

    const data = (await response.json()) as {
      daily?: {
        time?: string[];
        weather_code?: number[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_probability_max?: Array<number | null>;
      };
    };

    const times = data.daily?.time ?? [];
    const idx = times.indexOf(params.eventDate);
    if (idx === -1) {
      return {
        status: 'no_forecast',
        reason: `No daily forecast entry was returned for ${params.eventDate}.`,
      };
    }

    const code = data.daily?.weather_code?.[idx] ?? 0;
    const tempMaxC = data.daily?.temperature_2m_max?.[idx];
    const tempMinC = data.daily?.temperature_2m_min?.[idx];
    const precip = data.daily?.precipitation_probability_max?.[idx] ?? null;

    if (tempMaxC === undefined || tempMinC === undefined) {
      return {
        status: 'no_forecast',
        reason: 'Temperature forecast data was incomplete.',
      };
    }

    const interpreted = interpretWeatherCode(code);
    const forecast: EventWeatherForecast = {
      date: params.eventDate,
      locationLabel: locationLabel || `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
      latitude: lat,
      longitude: lon,
      weatherCode: code,
      condition: interpreted.condition,
      advisory:
        precip !== null && precip >= 60 && interpreted.advisory === 'favourable'
          ? 'attention'
          : interpreted.advisory,
      advisoryNote: interpreted.advisoryNote,
      tempMaxC,
      tempMinC,
      precipitationProbability: precip,
    };

    FORECAST_CACHE.set(cacheKey, { timestamp: Date.now(), data: forecast });
    return { status: 'ok', forecast };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return {
      status: 'api_error',
      reason: 'Weather service is currently unreachable. Your orders and readiness score are unaffected.',
    };
  }
}
