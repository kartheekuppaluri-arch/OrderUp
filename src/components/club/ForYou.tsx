import { Button } from '@/components/shared/Button';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { useClub, useRights, type Notice } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';
import { formatRelativeTimestamp, formatShortDate } from '@/utils/dateUtils';
import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';

const EXPENSE_NEWS = {
  expense_approved: 'approved your expense',
  expense_rejected: 'rejected your expense',
  expense_repaid: 'wrote down that your expense was paid back',
};

/** What happened that concerns this person, each with what they can do about it. Gone once dealt with. */
export function ForYou() {
  const club = useClub();
  const orders = useKitchenStore((state) => state.orders);
  const projects = useKitchenStore((state) => state.projects);
  const updateOrder = useKitchenStore((state) => state.updateOrder);
  const path = useKitchenPath();
  const rights = useRights();
  if (!club) return null;

  const nameOf = (id: string | null) => club.people.find((person) => person.id === id)?.name ?? 'Someone';
  const close = (notice: Notice, label = 'All right') => (
    <Button variant="ghost" size="sm" onClick={() => club.putAway([notice.id])}>
      {label}
    </Button>
  );

  const link = (to: string, label: string) => (
    <Link to={path(to)} className="inline-flex min-h-9 items-center text-sm font-semibold text-[#B03227] underline">
      {label}
    </Link>
  );
  const open = (order: string) => link(`/app/kitchen?order=${order}`, 'Open');
  const toPass = link('/app/kitchen#the-pass', 'Look at it');

  const tell = (notice: Notice): { text: ReactNode; detail?: string; actions: ReactNode } | null => {
    const who = nameOf(notice.actorId);
    const order = orders.find((one) => one.id === notice.orderId);
    const project = projects.find((one) => one.id === (notice.projectId ?? order?.projectId));
    const title = order && <strong className="font-semibold">{order.title}</strong>;
    switch (notice.kind) {
      case 'order_offered':
        if (!order?.isOffered || order.assigneeId !== club.me.id) return null;
        return {
          text: <>{who} offers you {title}</>,
          detail: [project?.name, order.dueDate && `due ${formatShortDate(order.dueDate)}`].filter(Boolean).join(', '),
          actions: (
            <>
              <Button size="sm" onClick={() => updateOrder(order.id, { isOffered: false })}>
                Take it
              </Button>
              <Button variant="outline" size="sm" onClick={() => updateOrder(order.id, { assigneeId: null })}>
                Not me
              </Button>
            </>
          ),
        };
      case 'order_declined':
        if (!order) return null;
        return {
          text: <>{who} cannot take {title}</>,
          detail: order.assigneeId ? `${nameOf(order.assigneeId)} has it now.` : 'It is free again.',
          actions: close(notice),
        };
      case 'order_moved_on':
        if (!order) return null;
        return {
          text: <>{who} took {title} off your hands</>,
          detail: order.assigneeId ? `${nameOf(order.assigneeId)} has it now.` : 'Nobody has it now.',
          actions: close(notice),
        };
      case 'sent_back':
        if (!order) return null;
        return {
          text: <>{who} sent {title} back from The Pass</>,
          detail: 'Open it to read why.',
          actions: <>{open(order.id)}{close(notice)}</>,
        };
      case 'order_released':
        if (!order || order.status === 'served') return null;
        return {
          text: <>Nothing holds up {title} any more</>,
          detail: 'Everything it waited for is served.',
          actions: <>{open(order.id)}{close(notice)}</>,
        };
      case 'commented':
        if (!order) return null;
        return {
          text: <>{who} said something about {title}</>,
          actions: <>{open(order.id)}{close(notice)}</>,
        };
      case 'asked_to_join':
        return {
          text: <><strong className="font-semibold">{nameOf(notice.aboutId)}</strong> wants to join the club</>,
          actions: (
            <Link to={path('/app/people')} className="inline-flex min-h-9 items-center text-sm font-semibold text-[#B03227] underline">
              Answer
            </Link>
          ),
        };
      case 'now_leads':
        if (!project) return null;
        return {
          text: <>{who} made you lead of <strong className="font-semibold">{project.name}</strong></>,
          detail: 'You can hand out its orders and set its dates.',
          actions: close(notice),
        };
      case 'key_offered':
        return {
          text: <>{who} asks you to take something over from <strong className="font-semibold">{nameOf(notice.aboutId)}</strong></>,
          actions: <>{link('/app/handover', 'See what it is')}{close(notice)}</>,
        };
      case 'key_declined':
        return {
          text: <>{who} cannot take that over from <strong className="font-semibold">{nameOf(notice.aboutId)}</strong></>,
          actions: <>{link('/app/handover', 'Ask somebody else')}{close(notice)}</>,
        };
      case 'expense_submitted':
        if (!club.me.keys.includes('till')) return null;
        return {
          text: <>{who} sent in an expense</>,
          actions: link(`/app/till?expense=${notice.expenseId}`, 'Look at it'),
        };
      case 'expense_approved':
      case 'expense_rejected':
      case 'expense_repaid':
        return {
          text: <>{who} {EXPENSE_NEWS[notice.kind]}</>,
          actions: <>{link(`/app/till?expense=${notice.expenseId}`, 'Open')}{close(notice)}</>,
        };
      default:
        return null;
    }
  };
  const shown = club.notices.flatMap((notice) => {
    const told = tell(notice);
    return told ? [{ notice, ...told }] : [];
  });
  // Taken from the board rather than from notices: someone made lead today looks at yesterday's too
  const passes = orders.filter((order) => order.atPass && rights.runs(order.projectId));
  if (shown.length === 0 && passes.length === 0) return null;

  return (
    <section aria-labelledby="for-you" className="mb-8">
      <h2 id="for-you" className="font-editorial text-2xl text-[#292827]">
        For you
      </h2>
      <ul className="mt-3 divide-y divide-dashed divide-[#292827]/25 border-y border-[#292827]/40">
        {passes.length > 0 && (
          <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
            <p className="min-w-0 flex-1 basis-60 text-sm break-words">
              <strong className="font-semibold">
                {passes.length === 1 ? passes[0].title : `${passes.length} orders`}
              </strong>{' '}
              {passes.length === 1 ? 'is finished and waits' : 'are finished and wait'} for a second look
            </p>
            {toPass}
          </li>
        )}
        {shown.map(({ notice, text, detail, actions }) => (
          <li key={notice.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
            <div className="min-w-0 flex-1 basis-60">
              <p className="text-sm break-words text-[#292827]">{text}</p>
              <p className="mt-0.5 text-xs text-[#54514C]">
                {[detail, formatRelativeTimestamp(notice.at)].filter(Boolean).join(' · ')}
              </p>
            </div>
            <div className="flex items-center gap-2">{actions}</div>
          </li>
        ))}
      </ul>
    </section>
  );
}
