import { Link } from 'react-router-dom';
import { Check, Circle, TriangleAlert } from 'lucide-react';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { loadSponsors } from '@/data-layer/sponsors';
import { useClub } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';
import { cn } from '@/utils/cn';
import { formatShortDate } from '@/utils/dateUtils';
import { dueFollowUps, receivedFor, standingOf, type Sponsorship, type Sponsors, type Standing } from '@/utils/sponsors';
import { formatPaise } from '@/utils/till';
import { useDesk } from '../useDesk';

export const LIST = 'divide-y divide-dashed divide-[#292827]/25 border-y border-[#292827]/40';
export const LINK = 'tap font-semibold text-[#B03227] underline';
export const useSponsors = (wanted = true) => useDesk(loadSponsors, 'sponsors', wanted);

const LOOK = {
  kept: { icon: Check, word: 'Kept', tone: 'border-[#2F6F4E] text-[#22543A]' },
  open: { icon: Circle, word: 'To do', tone: 'border-[#66625C] text-[#54514C]' },
  'at-risk': { icon: TriangleAlert, word: 'At risk', tone: 'border-[#C83E32] text-[#9E2A20]' },
} as const;
export function StandingMark({ state }: { state: Standing['state'] }) {
  const { icon: Icon, word, tone } = LOOK[state];
  return (
    <span className={cn('inline-flex w-20 shrink-0 items-center gap-1.5 rounded-[3px] border px-2 py-0.5 text-xs font-semibold', tone)}>
      <Icon className="h-3 w-3" aria-hidden="true" />
      {word}
    </span>
  );
}

/** An amount never stands alone: whether it is hoped for, pledged or received is part of it. */
export function Amounts({ sponsorship, received }: { sponsorship: Sponsorship; received: Sponsors['received'] }) {
  if (sponsorship.stage === 'declined') return null;
  if (sponsorship.stage !== 'pledged') {
    return sponsorship.estimated_paise ? <span className="text-[#54514C]">Hoping for {formatPaise(sponsorship.estimated_paise)}</span> : null;
  }
  const got = receivedFor(sponsorship.id, received);
  const pledged = sponsorship.pledged_paise ?? 0;
  return (
    <span>
      {pledged > 0 && (
        <>
          <strong className="font-semibold">{formatPaise(pledged)} pledged</strong>, {formatPaise(got)} received
        </>
      )}
      {sponsorship.in_kind && `${pledged > 0 ? ', and ' : ''}${sponsorship.in_kind}`}
    </span>
  );
}

/** What needs someone today: talks to follow up, and promises in danger. Says nothing when there is nothing. */
export function SponsorNews({ sponsors, mineFirst }: { sponsors: Sponsors; mineFirst: string }) {
  const path = useKitchenPath();
  const orders = useKitchenStore((state) => state.orders);
  const company = (one: Sponsorship) => sponsors.companies.find((each) => each.id === one.company_id);
  const due = dueFollowUps(sponsors.sponsorships).sort((a, b) => Number(b.owner_id === mineFirst) - Number(a.owner_id === mineFirst));
  const risks = sponsors.promises.flatMap((promise) => {
    const standing = standingOf(promise, orders);
    const sponsorship = sponsors.sponsorships.find((one) => one.id === promise.sponsorship_id);
    return standing.state === 'at-risk' && sponsorship ? [{ promise, standing, sponsorship }] : [];
  });
  if (due.length === 0 && risks.length === 0) return null;
  return (
    <ul className={LIST}>
      {risks.map(({ promise, standing, sponsorship }) => (
        <li key={promise.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2.5 text-sm">
          <StandingMark state="at-risk" />
          <span className="min-w-0 flex-1 basis-56 break-words">
            <Link to={path(`/app/sponsors/${sponsorship.company_id}`)} className="tap font-semibold hover:underline">{promise.text}</Link>, promised to {company(sponsorship)?.name}.{' '}
            <span className="text-[#54514C]">{standing.why}</span>
          </span>
          {orders.some((one) => one.id === promise.order_id)
            ? <Link to={path(`/app/kitchen?order=${promise.order_id}`)} className={LINK}>Open the order</Link>
            : <Link to={path(`/app/sponsors/${sponsorship.company_id}`)} className={LINK}>Choose another order</Link>}
        </li>
      ))}
      {due.map((one) => (
        <li key={one.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2.5 text-sm">
          <span className="w-20 shrink-0 font-mono text-xs text-[#B03227]">{formatShortDate(one.follow_up_on)}</span>
          <span className="min-w-0 flex-1 basis-56 break-words">
            <strong className="font-semibold">{company(one)?.name}</strong>: {one.next_step || 'follow up'}
          </span>
          <Link to={path(`/app/sponsors/${one.company_id}`)} className={LINK}>Open</Link>
        </li>
      ))}
    </ul>
  );
}

/** The same on Today, for people with the key. */
export function SponsorsToday() {
  const club = useClub()!;
  const holds = club.me.keys.includes('sponsors');
  const { data } = useSponsors(holds);
  const orders = useKitchenStore((state) => state.orders);
  if (!holds || !data) return null;
  const quiet = dueFollowUps(data.sponsorships).length === 0 && !data.promises.some((one) => standingOf(one, orders).state === 'at-risk');
  if (quiet) return null;
  return (
    <section aria-labelledby="sponsors-heading" className="mb-8">
      <h2 id="sponsors-heading" className="mb-3 font-editorial text-2xl">Sponsors</h2>
      <SponsorNews sponsors={data} mineFirst={club.me.id} />
    </section>
  );
}
