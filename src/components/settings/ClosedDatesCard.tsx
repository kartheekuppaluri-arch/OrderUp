import { useEffect, useState, type FormEvent } from 'react';
import { CalendarX2, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { ClosedDate, ClosedDateKind } from '@/types';
import { Button } from '@/components/shared/Button';
import { Card } from '@/components/shared/Card';
import { ERROR_CLASS, FIELD_CLASS, LABEL_CLASS } from '@/components/shared/fieldStyles';
import { useHolidayStatus, useSchedule, type HolidayStatus } from '@/hooks/useSchedule';
import {
  countryName,
  DEFAULT_HOLIDAY_COUNTRY,
  fetchHolidayCountries,
  HOLIDAY_SOURCE_URL,
  type HolidayCountry,
} from '@/services/holidayService';
import { useKitchenStore } from '@/store/useKitchenStore';
import { formatShortDate, getTodayIsoDate } from '@/utils/dateUtils';
import { formatDateRange } from '@/utils/schedule';
import { closedDateSchema } from '@/utils/validation';

const KIND_LABEL: Record<ClosedDateKind, string> = {
  'college-holiday': 'College holiday',
  exams: 'Exams',
  other: 'Other',
};
const EMPTY_FORM = { label: '', kind: 'college-holiday' as ClosedDateKind, startDate: '', endDate: '' };
const NO_DATES: ClosedDate[] = [];

export function ClosedDatesCard() {
  const closedDates = useKitchenStore((state) => state.workspace.closedDates ?? NO_DATES);
  const country = useKitchenStore((s) => s.workspace.holidayCountry ?? DEFAULT_HOLIDAY_COUNTRY);
  const region = useKitchenStore((s) => s.workspace.holidayRegion);
  const setHolidayPlace = useKitchenStore((state) => state.setHolidayPlace);
  const saveClosedDates = useKitchenStore((state) => state.saveClosedDates);
  const removeClosedDate = useKitchenStore((state) => state.removeClosedDate);
  const { holidays } = useSchedule();
  const { status, retry } = useHolidayStatus();

  const [countries, setCountries] = useState<HolidayCountry[]>([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    fetchHolidayCountries()
      .then((list) => active && setCountries(list))
      .catch(() => undefined); // The current country stays selectable
    return () => {
      active = false;
    };
  }, []);

  const options = [
    ...countries.filter((item) => item.code !== country && item.code !== 'IN'),
    ...[...new Set([country, 'IN'])].map((code) => ({ code, name: countryName(code), regions: [] })),
  ].sort((a, b) => a.name.localeCompare(b.name));
  const today = getTodayIsoDate();
  const next = holidays.find((holiday) => holiday.nationwide && holiday.date >= today);
  const regions = countries.find((item) => item.code === country)?.regions ?? [];
  // Until the list arrives, or if it never does, the saved state stays selected
  const regionOptions =
    region && !regions.some((item) => item.code === region)
      ? [...regions, { code: region, name: region }]
      : regions;

  const statusText: Record<HolidayStatus, string> = {
    loading: 'Looking up public holidays...',
    ok: next
      ? `Next public holiday: ${next.name}, ${formatShortDate(next.date)}.`
      : 'Public holidays loaded. None are left in the years you have plans for.',
    stale: 'Showing saved holidays, because the service could not be reached.',
    no_data: `The holiday service has nothing for ${countryName(country)} this year. Add the days that matter below.`,
    error: 'Public holidays could not be loaded. Your own dates still work.',
  };

  const reset = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setErrors({});
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = closedDateSchema.safeParse({
      ...form,
      id: editingId ?? `closed-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      endDate: form.endDate || form.startDate,
    });
    if (!parsed.success) {
      setErrors(
        Object.fromEntries(parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message]).reverse()),
      );
      return;
    }
    saveClosedDates([parsed.data]);
    toast.success(`${editingId ? 'Updated' : 'Added'} "${parsed.data.label}".`);
    reset();
  };

  return (
    <Card variant="editorial" id="closed-dates" className="scroll-mt-20 p-4 sm:p-6">
      <div className="flex items-center gap-2.5 border-b border-dashed border-[#292827]/20 pb-4">
        <CalendarX2 className="h-4 w-4 text-[#C83E32]" aria-hidden="true" />
        <h2 className="font-editorial text-xl text-[#292827]">Holidays &amp; Closed Dates</h2>
      </div>
      <p className="mt-4 text-sm leading-relaxed text-[#54514C]">
        ORDER UP warns you when a deadline or event lands on one of these. It never moves a date for
        you. Colleges often differ from the public list, so add your own below.
      </p>

      <div className="mt-5 grid gap-3.5 sm:grid-cols-2">
        <div>
          <label htmlFor="holiday-country" className={LABEL_CLASS}>
            Public holidays for
          </label>
          <select
            id="holiday-country"
            value={country}
            onChange={(event) => setHolidayPlace(event.target.value)}
            className={FIELD_CLASS}
          >
            {options.map((item) => (
              <option key={item.code} value={item.code}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
        {regionOptions.length > 0 && (
          <div>
            <label htmlFor="holiday-region" className={LABEL_CLASS}>
              State or region
            </label>
            <select
              id="holiday-region"
              value={region ?? ''}
              onChange={(event) => setHolidayPlace(country, event.target.value || undefined)}
              className={FIELD_CLASS}
            >
              <option value="">All of {countryName(country)}</option>
              {regionOptions.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      <div>
        <p role="status" className="mt-2 text-xs text-[#54514C]">
          {statusText[status]}{' '}
          {status === 'ok' && (
            <span>
              Data from{' '}
              <a href={HOLIDAY_SOURCE_URL} target="_blank" rel="noopener noreferrer" className="underline">
                TurnShift
              </a>
              .
            </span>
          )}
        </p>
        {(status === 'error' || status === 'stale') && (
          <Button
            variant="outline"
            size="sm"
            className="mt-2"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={retry}
          >
            Try again
          </Button>
        )}
      </div>

      <div className="mt-6 border-t border-dashed border-[#292827]/20 pt-5">
        <h3 className="font-editorial text-lg text-[#292827]">Your club&apos;s dates</h3>
        {closedDates.length === 0 ? (
          <p className="mt-1.5 text-sm text-[#54514C]">
            None yet. Add college holidays, exam weeks or days the campus is shut.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-dashed divide-[#292827]/20">
            {closedDates.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold break-words text-[#292827]">{entry.label}</p>
                  <p className="font-mono text-[11px] text-[#54514C]">
                    {formatDateRange(entry.startDate, entry.endDate)} • {KIND_LABEL[entry.kind]}
                    {entry.endDate < today && ' • Past'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center">
                  <button
                    type="button"
                    aria-label={`Edit ${entry.label}`}
                    onClick={() => {
                      setEditingId(entry.id);
                      setErrors({});
                      setForm({
                        label: entry.label,
                        kind: entry.kind,
                        startDate: entry.startDate,
                        endDate: entry.endDate === entry.startDate ? '' : entry.endDate,
                      });
                      document.getElementById('closed-label')?.focus();
                    }}
                    className="tap press inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[4px] text-[#54514C] hover:bg-[#EAE0C8]"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${entry.label}`}
                    onClick={() => {
                      removeClosedDate(entry.id);
                      if (editingId === entry.id) reset();
                      toast.success(`Removed "${entry.label}".`, {
                        action: { label: 'Undo', onClick: () => saveClosedDates([entry]) },
                      });
                    }}
                    className="tap press inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[4px] text-[#54514C] hover:bg-[#F7E1DE] hover:text-[#C83E32]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <form
          onSubmit={handleSubmit}
          noValidate
          aria-label={editingId ? 'Edit closed dates' : 'Add closed dates'}
          className="mt-4 grid gap-3.5 sm:grid-cols-2"
        >
          <div>
            <label htmlFor="closed-label" className={LABEL_CLASS}>
              Name
            </label>
            <input
              id="closed-label"
              type="text"
              value={form.label}
              placeholder="e.g. Mid-semester exams"
              onChange={(event) => setForm({ ...form, label: event.target.value })}
              className={FIELD_CLASS}
            />
            {errors.label && <p role="alert" className={ERROR_CLASS}>{errors.label}</p>}
          </div>
          <div>
            <label htmlFor="closed-kind" className={LABEL_CLASS}>
              Type
            </label>
            <select
              id="closed-kind"
              value={form.kind}
              onChange={(event) => setForm({ ...form, kind: event.target.value as ClosedDateKind })}
              className={FIELD_CLASS}
            >
              {Object.entries(KIND_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="closed-start" className={LABEL_CLASS}>
              First day
            </label>
            <input
              id="closed-start"
              type="date"
              value={form.startDate}
              onChange={(event) => setForm({ ...form, startDate: event.target.value })}
              className={`${FIELD_CLASS} font-mono`}
            />
            {errors.startDate && <p role="alert" className={ERROR_CLASS}>{errors.startDate}</p>}
          </div>
          <div>
            <label htmlFor="closed-end" className={LABEL_CLASS}>
              Last day (optional)
            </label>
            <input
              id="closed-end"
              type="date"
              value={form.endDate}
              min={form.startDate || undefined}
              onChange={(event) => setForm({ ...form, endDate: event.target.value })}
              className={`${FIELD_CLASS} font-mono`}
            />
            {errors.endDate && !errors.startDate && (
              <p role="alert" className={ERROR_CLASS}>{errors.endDate}</p>
            )}
          </div>
          <div className="flex justify-end gap-2.5 sm:col-span-2 max-sm:[&>button]:flex-1">
            {editingId && (
              <Button variant="outline" size="sm" onClick={reset}>
                Cancel
              </Button>
            )}
            <Button type="submit" variant="secondary" size="sm">
              {editingId ? 'Save dates' : 'Add dates'}
            </Button>
          </div>
        </form>
      </div>
    </Card>
  );
}
