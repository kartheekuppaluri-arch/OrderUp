import { useCallback, useEffect, useMemo } from 'react';
import { DEFAULT_HOLIDAY_COUNTRY, type PublicHoliday } from '@/services/holidayService';
import { holidayKey, useHolidayStore } from '@/store/useHolidayStore';
import { useKitchenStore } from '@/store/useKitchenStore';
import type { ClosedDate } from '@/types';
import type { ScheduleContext } from '@/utils/schedule';

const NO_DATES: ClosedDate[] = [];

/** The state the club chose, or else its country. */
const usePlace = () =>
  useKitchenStore(
    (s) => s.workspace.holidayRegion ?? s.workspace.holidayCountry ?? DEFAULT_HOLIDAY_COUNTRY,
  );

/** This year plus any later year the club already has dates in. */
function useRelevantYears(): number[] {
  const projects = useKitchenStore((state) => state.projects);
  const orders = useKitchenStore((state) => state.orders);
  return useMemo(() => {
    const current = new Date().getFullYear();
    const dates = [...projects.map((p) => p.deadline), ...orders.map((o) => o.dueDate ?? '')];
    const years = dates.map((date) => Number(date.slice(0, 4)));
    return [...new Set([current, ...years.filter((y) => y > current && y <= current + 2)])].sort();
  }, [projects, orders]);
}

/** Mounted once, in the app shell: fetches the public holidays everything else reads. */
export function useHolidayLoader(): void {
  const place = usePlace();
  const years = useRelevantYears();
  const load = useHolidayStore((state) => state.load);
  useEffect(() => {
    const refresh = () => void load(place, years);
    refresh();
    window.addEventListener('online', refresh);
    return () => window.removeEventListener('online', refresh);
  }, [place, years, load]);
}

export type HolidayStatus = 'loading' | 'ok' | 'stale' | 'no_data' | 'error';

export function useSchedule(): ScheduleContext {
  const place = usePlace();
  const closedDates = useKitchenStore((s) => s.workspace.closedDates ?? NO_DATES);
  const results = useHolidayStore((state) => state.results);
  return useMemo(() => {
    const holidays = Object.entries(results).flatMap(([key, result]): PublicHoliday[] =>
      key.startsWith(`${place}:`) && result.status === 'ok' ? result.holidays : [],
    );
    // A holiday the club also wrote down itself is one day off, not two
    const isListed = (holiday: PublicHoliday) =>
      closedDates.some(
        (entry) =>
          entry.label === holiday.name && entry.startDate <= holiday.date && holiday.date <= entry.endDate,
      );
    return { holidays: holidays.filter((holiday) => !isListed(holiday)), closedDates };
  }, [place, closedDates, results]);
}

/** How the holiday lookup went, for the few places that explain it. */
export function useHolidayStatus() {
  const place = usePlace();
  const years = useRelevantYears();
  const results = useHolidayStore((state) => state.results);
  const loading = useHolidayStore((state) => state.loading);
  const load = useHolidayStore((state) => state.load);
  const retry = useCallback(() => void load(place, years, true), [place, years, load]);

  const keys = years.map((year) => holidayKey(place, year));
  const found = keys.map((key) => results[key]);
  let status: HolidayStatus = 'no_data';
  if (keys.some((key) => loading[key] || !results[key])) status = 'loading';
  else if (found.some((result) => result.status === 'error')) status = 'error';
  else if (found.some((result) => result.status === 'ok' && result.stale)) status = 'stale';
  else if (found.some((result) => result.status === 'ok')) status = 'ok';
  return { place, status, retry };
}
