import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { CompanyForm } from '@/components/club/sponsors/forms';
import { Amounts, LIST, SponsorNews, useSponsors } from '@/components/club/sponsors/parts';
import { PageHeader } from '@/components/layout/PageHeader';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { Button } from '@/components/shared/Button';
import { EmptyState } from '@/components/shared/EmptyState';
import { useClub } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';
import { formatShortDate } from '@/utils/dateUtils';
import { sponsorMoney, STAGE_LABEL, type Sponsors, type Stage } from '@/utils/sponsors';
import { formatPaise } from '@/utils/till';

/** Closest to a yes first: that is where a call today matters most. */
const ORDER: Stage[] = ['pledged', 'talking', 'asked', 'idea', 'declined'];

/** The regulars' book: who supports the club, what they said, and what they were promised. */
export function SponsorsPage() {
  const club = useClub()!;
  const holds = club.me.keys.includes('sponsors');
  const desk = useSponsors(holds);
  const navigate = useNavigate();
  const path = useKitchenPath();
  const [adding, setAdding] = useState(false);
  const { data } = desk;
  if (!holds) return <NoKey />;
  return (
    <div>
      <PageHeader eyebrow="Sponsors" title="The regulars' book" description="What they gave, what they said, and what you promised them."
        actions={<Button leftIcon={<Plus className="h-4 w-4" />} disabled={!data} onClick={() => setAdding(true)}>New company</Button>} />
      <Trouble desk={desk} />
      {data && data.companies.length === 0 && (
        <EmptyState title="The book is empty" description="Write down the first company you want to ask. Only people with the Sponsors key can read this."
          action={<Button size="sm" onClick={() => setAdding(true)}>Add a company</Button>} />
      )}
      {data && data.companies.length > 0 && <Book data={data} me={club.me.id} />}
      {adding && <CompanyForm desk={desk} onClose={() => setAdding(false)} onAdded={(id) => navigate(path(`/app/sponsors/${id}`))} />}
    </div>
  );
}

export const NoKey = () => (
  <EmptyState title="This needs the Sponsors key" description="Sponsor contacts and amounts are kept to a few people. The owner of the club can give you the key." />
);

export function Trouble({ desk }: { desk: ReturnType<typeof useSponsors> }) {
  if (!desk.problem) return desk.data ? null : <p role="status" className="text-sm text-[#54514C]">Opening the book</p>;
  return (
    <div role="alert" className="mb-6 flex flex-wrap items-center gap-3 border-l-2 border-[#C83E32] pl-3 text-sm">
      <span>{desk.problem} {desk.data ? 'What you see may be out of date.' : 'The book needs a connection.'}</span>
      <Button variant="outline" size="sm" onClick={() => void desk.reload()}>Try again</Button>
    </div>
  );
}

function Book({ data, me }: { data: Sponsors; me: string }) {
  const path = useKitchenPath();
  const projects = useKitchenStore((state) => state.projects);
  const [search, setSearch] = useState('');
  const money = sponsorMoney(data);
  const words = search.trim().toLowerCase();
  const companies = data.companies.filter((one) => !words || `${one.name} ${one.industry}`.toLowerCase().includes(words));
  const names = new Map(companies.map((one) => [one.id, one]));
  const quiet = companies.filter((one) => !data.sponsorships.some((each) => each.company_id === one.id));
  const row = (id: string) => <Link to={path(`/app/sponsors/${id}`)} className="tap font-editorial text-lg break-words hover:text-[#B03227] hover:underline">{names.get(id)!.name}</Link>;
  return (
    <div className="space-y-9">
      <SponsorNews sponsors={data} mineFirst={me} />
      <dl className="grid border-y border-[#292827] sm:grid-cols-3 sm:divide-x sm:divide-dashed sm:divide-[#292827]/30">
        {([['Received', money.received, 'written down in the Till'], ['Pledged', money.pledged, 'their word, including what has arrived'], ['Hoped for', money.hopedFor, 'your own estimates, nothing more']] as const).map(([name, amount, hint]) => (
          <div key={name} className="py-3 sm:px-4 sm:first:pl-0">
            <dt className="text-sm font-semibold">{name}</dt>
            <dd className="mt-1 font-mono text-xl tabular-nums">{formatPaise(amount)}</dd>
            <dd className="text-xs text-[#54514C]">{hint}</dd>
          </div>
        ))}
      </dl>
      {data.companies.length > 5 && (
        <label className="block max-w-sm">
          <span className="sr-only">Search companies</span>
          <input type="search" placeholder="Search companies" value={search} onChange={(event) => setSearch(event.target.value)}
            className="min-h-11 w-full rounded-[5px] border border-[#292827]/40 bg-[#FAF6EC] px-3 text-sm" />
        </label>
      )}
      {companies.length === 0 && <p className="text-sm text-[#54514C]">No company matches.</p>}
      {ORDER.map((stage) => {
        const list = data.sponsorships.filter((one) => one.stage === stage && names.has(one.company_id));
        if (list.length === 0) return null;
        return (
          <section key={stage}>
            <h2 className="mb-2 font-editorial text-2xl">{STAGE_LABEL[stage]}</h2>
            <ul className={LIST}>
              {list.map((one) => (
                <li key={one.id} className="grid gap-x-6 gap-y-1 py-3 text-sm sm:grid-cols-[1fr_1fr_1fr] sm:items-baseline">
                  <div className="min-w-0">
                    {row(one.company_id)}
                    <p className="text-xs text-[#54514C]">{[projects.find((project) => project.id === one.project_id)?.name ?? 'The whole club', one.package].filter(Boolean).join(' · ')}</p>
                  </div>
                  <Amounts sponsorship={one} received={data.received} />
                  <p className="break-words text-[#54514C]">
                    {one.stage === 'declined' ? one.lost_reason : [one.next_step, one.follow_up_on && `on ${formatShortDate(one.follow_up_on)}`].filter(Boolean).join(', ') || 'No next step'}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {quiet.length > 0 && (
        <section>
          <h2 className="mb-2 font-editorial text-2xl">In the book, nothing planned</h2>
          <ul className={LIST}>{quiet.map((one) => <li key={one.id} className="py-3">{row(one.id)}</li>)}</ul>
        </section>
      )}
    </div>
  );
}
