import { create } from 'zustand';
import { fetchHolidays, type HolidayResult } from '@/services/holidayService';

interface HolidayState {
  /** Keyed by "IN-TN:2027". Fetched facts, not club data, so they stay out of the saved workspace. */
  results: Record<string, HolidayResult>;
  loading: Record<string, boolean>;
  /** `place` is a country or one of its states. */
  load: (place: string, years: number[], force?: boolean) => Promise<void>;
}

export const holidayKey = (place: string, year: number) => `${place}:${year}`;

export const useHolidayStore = create<HolidayState>((set, get) => ({
  results: {},
  loading: {},
  load: async (place, years, force = false) => {
    await Promise.all(
      years.map(async (year) => {
        const key = holidayKey(place, year);
        const { results, loading } = get();
        // An earlier failure is worth another try; a real answer is not asked for twice
        const settled = results[key] && results[key].status !== 'error';
        if (loading[key] || (settled && !force)) return;
        set((state) => ({ loading: { ...state.loading, [key]: true } }));
        const result = await fetchHolidays(place, year, { force });
        set((state) => ({
          results: { ...state.results, [key]: result },
          loading: { ...state.loading, [key]: false },
        }));
      }),
    );
  },
}));
