import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useBook } from '@/components/club/close/parts';
import { PageHeader } from '@/components/layout/PageHeader';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { Button } from '@/components/shared/Button';
import { EmptyState } from '@/components/shared/EmptyState';
import { FIELD_CLASS } from '@/components/shared/fieldStyles';
import { searchBook, when } from '@/utils/recipes';

/** Every closed event, the newest first, found by anything that happened at it. */
export function RecipesPage() {
  const path = useKitchenPath();
  const { data, problem, reload } = useBook();
  const [search, setSearch] = useState('');
  const closed = data?.recipes.filter((one) => !one.reopened_at) ?? [];
  const found = searchBook(closed, search);
  const years = [...new Set(found.map((one) => one.facts.deadline.slice(0, 4)))].sort().reverse();
  return (
    <div>
      <PageHeader title="Recipe Book" description="What the club has done, and what it learned. Start the next one from here." />
      {problem && <p role="alert" className="mb-5 border-l-2 border-[#C83E32] pl-3 text-sm">{problem} <Button variant="ghost" size="sm" onClick={() => void reload()}>Try again</Button></p>}
      {!data && !problem && <p role="status" className="text-sm text-[#54514C]">Opening the book</p>}
      {data && closed.length === 0 && (
        <EmptyState title="No recipes yet" description="When an event is over, close it from its page. Its orders, schedule and lessons are kept here for the next crew."
          action={<Link to={path('/app/events')}><Button size="sm">Go to events</Button></Link>} />
      )}
      {closed.length > 0 && (
        <>
          <input type="search" aria-label="Search the Recipe Book" placeholder="An event, a place, a lesson" value={search} onChange={(event) => setSearch(event.target.value)} className={`${FIELD_CLASS} mb-7 max-w-sm`} />
          {found.length === 0 && <p className="text-sm text-[#54514C]">Nothing in the book matches.</p>}
          <div className="space-y-8">
            {years.map((year) => (
              <section key={year} aria-labelledby={`year-${year}`} className="grid gap-x-10 sm:grid-cols-[5rem_1fr]">
                <h2 id={`year-${year}`} className="mb-2 font-editorial text-2xl">{year}</h2>
                <ul className="border-t border-[#292827]">
                  {found.filter((one) => one.facts.deadline.startsWith(year)).sort((a, b) => b.facts.deadline.localeCompare(a.facts.deadline)).map((one) => (
                    <li key={one.id} className="border-b border-[#292827]/40">
                      <Link to={path(`/app/recipes/${one.id}`)} className="grid gap-x-6 gap-y-1 px-1 py-4 hover:bg-[#EAE0C8]/60 sm:grid-cols-[1fr_auto] sm:items-baseline">
                        <span className="min-w-0">
                          <span className="block font-editorial text-xl leading-snug break-words">{one.facts.name}</span>
                          <span className="block text-xs text-[#54514C]">{[one.facts.category, when(one.facts), one.facts.location].filter(Boolean).join(' · ')}</span>
                          {one.next_time && <span className="mt-1 line-clamp-2 text-sm break-words">{one.next_time}</span>}
                        </span>
                        <span className="text-sm">{one.serves !== null && `Served ${one.serves} people`}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
