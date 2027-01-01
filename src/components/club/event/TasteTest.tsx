import { Link } from 'react-router-dom';
import { Check, CircleHelp, X } from 'lucide-react';
import type { EventTab } from '@/components/events/EventDetailsModal';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { useHolidayStatus, useSchedule } from '@/hooks/useSchedule';
import { useClub, useRights } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';
import type { Project } from '@/types';
import { cn } from '@/utils/cn';
import type { Booking } from '@/utils/service';
import { tasteTest, type Taste, type TasteState } from '@/utils/tasteTest';

const LOOK: Record<TasteState, { icon: typeof Check; word: string; tone: string }> = {
  passed: { icon: Check, word: 'Yes', tone: 'border-[#2F6F4E] text-[#22543A] bg-[#DFEDE4]' },
  failed: { icon: X, word: 'Not yet', tone: 'border-[#C83E32] text-[#9E2A20] bg-[#F7E1DE]' },
  unknown: { icon: CircleHelp, word: 'Not known', tone: 'border-[#875C0C] text-[#875C0C] bg-[#F9EED6]' },
};
const NAMED = 3;

export function useTasteTest(project: Project, bookings: Booking[] = []): Taste[] {
  const orders = useKitchenStore((state) => state.orders);
  const people = useClub()?.people ?? [];
  const schedule = useSchedule();
  const { status } = useHolidayStatus();
  const leads = people.filter((person) => person.leads.includes(project.id)).map((person) => person.name);
  return tasteTest({ project, orders, leads, schedule, holidays: status, bookings });
}

/** Is it ready? A list of questions, each answered with what was found, and what to do about it. */
export function TasteTest({ project, tastes, onOpen }: { project: Project; tastes: Taste[]; onOpen: (tab: EventTab) => void }) {
  const path = useKitchenPath();
  const rights = useRights();
  const passed = tastes.filter((taste) => taste.state === 'passed').length;
  const act = ({ action }: Taste) => {
    if (!action) return null;
    // Everyone may open an order. Venue, date, sign-ups and leads are for whoever runs the event
    if ((action.tab && !rights.runs(project.id)) || (action.page === 'people' && !rights.organiser)) return null;
    const look = 'inline-flex min-h-9 shrink-0 cursor-pointer items-center text-sm font-semibold text-[#B03227] underline max-lg:min-h-11';
    if (action.tab) {
      return (
        <button type="button" className={look} onClick={() => onOpen(action.tab!)}>
          {action.label}
        </button>
      );
    }
    return (
      <Link className={look} to={path(action.order ? `/app/kitchen?order=${action.order}` : `/app/${action.page}`)}>
        {action.label}
      </Link>
    );
  };
  return (
    <>
      <p className="text-sm text-[#54514C]">
        {passed} of {tastes.length} answered with yes. Worked out just now from what the club has written down.
      </p>
      <ul className="mt-3 divide-y divide-dashed divide-[#292827]/25 border-y border-[#292827]/40">
        {tastes.map((taste) => {
          const { icon: Icon, word, tone } = LOOK[taste.state];
          return (
            <li key={taste.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 py-3">
              <span className={cn('mt-0.5 inline-flex w-28 shrink-0 items-center gap-1.5 rounded-[3px] border px-2 py-0.5 text-xs font-semibold', tone)}>
                <Icon className="h-3 w-3" aria-hidden="true" />
                {word}
              </span>
              <div className="min-w-0 flex-1 basis-56">
                <h3 className="text-sm font-semibold">{taste.question}</h3>
                <p className="mt-0.5 text-xs leading-relaxed break-words text-[#54514C]">
                  {taste.evidence}{' '}
                  {taste.orders.slice(0, NAMED).map((order, index) => (
                    <span key={order.id}>
                      {index > 0 && ', '}
                      <Link to={path(`/app/kitchen?order=${order.id}`)} className="tap font-medium text-[#292827] underline">
                        {order.title}
                      </Link>
                    </span>
                  ))}
                  {taste.orders.length > NAMED && ` and ${taste.orders.length - NAMED} more`}
                </p>
              </div>
              {act(taste)}
            </li>
          );
        })}
      </ul>
    </>
  );
}
