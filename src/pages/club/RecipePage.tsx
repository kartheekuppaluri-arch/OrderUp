import { useState, type ReactNode } from 'react';
import { ArrowLeft, Copy, Printer } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { copied, LINK, ReviewForm, StartAgain, useBook } from '@/components/club/close/parts';
import { useTill } from '@/components/club/till/useTill';
import { PageHeader } from '@/components/layout/PageHeader';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { Button } from '@/components/shared/Button';
import { EmptyState } from '@/components/shared/EmptyState';
import { FIELD_CLASS } from '@/components/shared/fieldStyles';
import { DialogActions, Modal } from '@/components/shared/Modal';
import { useClub, useRights } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';
import { formatShortDate } from '@/utils/dateUtils';
import { compare, daysOut, isLate, method, when, type Recipe, type RecipeBook } from '@/utils/recipes';
import { budgets, formatPaise } from '@/utils/till';

const ROWS = 'divide-y divide-dashed divide-[#292827]/25 border-y border-[#292827]/40 text-sm';
const Part = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => (
  <section aria-labelledby={id}><h2 id={id} className="mb-2 font-editorial text-2xl">{title}</h2>{children}</section>
);

export function RecipePage() {
  const { recipe: id } = useParams();
  const path = useKitchenPath();
  const desk = useBook();
  const recipe = desk.data?.recipes.find((one) => one.id === id);
  return (
    <div>
      <Link to={path('/app/recipes')} className="tap mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#54514C] hover:text-[#292827]">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Recipe Book
      </Link>
      {desk.problem && <p role="alert" className="mb-5 border-l-2 border-[#C83E32] pl-3 text-sm">{desk.problem}</p>}
      {!desk.data && !desk.problem && <p role="status" className="text-sm text-[#54514C]">Opening the recipe</p>}
      {recipe && <Card key={recipe.id} desk={desk} recipe={recipe} />}
      {desk.data && !recipe && <EmptyState title="This recipe is not here" description="The address may be wrong, or it belongs to another club." />}
    </div>
  );
}

function Card({ desk, recipe }: { desk: ReturnType<typeof useBook>; recipe: Recipe }) {
  const club = useClub()!;
  const rights = useRights();
  const path = useKitchenPath();
  const projects = useKitchenStore((state) => state.projects);
  const [open, setOpen] = useState<'again' | 'review' | 'report' | null>(null);
  const close = () => setOpen(null);
  const { facts } = recipe;
  const late = facts.orders.filter(isLate).length;
  const copies = desk.data!.lineage.filter((one) => one.made_from === recipe.id).flatMap((one) => projects.find((each) => each.id === one.id) ?? []);
  const review = [['Next time', recipe.next_time], ['Went well', recipe.went_well], ['Went wrong or came late', recipe.went_badly]].filter(([, text]) => text);
  return (
    <>
      <PageHeader eyebrow={recipe.serves === null ? facts.category : `Served ${recipe.serves} people`} title={facts.name} description={[when(facts), facts.location].filter(Boolean).join(', ')}
        actions={<>
          <Button variant="outline" onClick={() => setOpen('report')}>Report for the college</Button>
          {rights.organiser && <Button onClick={() => setOpen('again')}>Start again from this</Button>}
        </>} />
      <p className="-mt-2 mb-7 text-sm text-[#54514C] sm:-mt-4">
        {facts.leads.length > 0 && `Led by ${facts.leads.join(', ')}. `}Closed by {desk.person(recipe.closed_by)} on {formatShortDate(recipe.closed_at.slice(0, 10))}.
        {recipe.reopened_at && ' The event has been opened again since, so this is how it was before.'}
        {copies.length > 0 && <> Made from it: {copies.map((one, at) => <span key={one.id}>{at > 0 && ', '}<Link to={path(`/app/events/${one.id}`)} className={LINK}>{one.name}</Link></span>)}.</>}
      </p>
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[3fr_2fr]">
        <div className="min-w-0 space-y-10">
          <Part id="lessons" title="What they learned">
            {review.length === 0 && <p className="text-sm text-[#54514C]">Nobody wrote anything down.</p>}
            <dl className="space-y-3">
              {review.map(([label, text]) => <div key={label}><dt className="text-sm font-semibold">{label}</dt><dd className="break-words whitespace-pre-line">{text}</dd></div>)}
            </dl>
            {rights.runs(recipe.project_id) && <Button variant="outline" size="sm" className="mt-4" onClick={() => setOpen('review')}>Change the review</Button>}
          </Part>
          <Part id="method" title="Method">
            <p className="mb-3 text-sm">{facts.orders.length} served{late > 0 && `, ${late} of them late`}{facts.scrapped > 0 && `, ${facts.scrapped} scrapped`}.</p>
            {method(facts).map((day) => (
              <div key={day.when} className="grid gap-x-5 border-t border-[#292827]/40 py-2.5 text-sm sm:grid-cols-[8rem_1fr]">
                <h3 className="font-semibold">{day.when}</h3>
                <ul className="space-y-1.5">
                  {day.orders.map((one) => (
                    <li key={one.id} className="break-words">
                      {one.title}
                      <span className="text-[#54514C]">{[one.by, one.station, isLate(one) && `served ${one.served_in! - one.due_in!} day${one.served_in! - one.due_in! === 1 ? '' : 's'} late`].filter(Boolean).map((text) => `, ${text}`).join('')}</span>
                      {one.checks.length > 0 && <span className="block text-xs text-[#54514C]">{one.checks.join(', ')}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </Part>
        </div>
        <div className="min-w-0 space-y-10">
          {facts.sessions.length > 0 && (
            <Part id="day" title="The day">
              <ul className={ROWS}>
                {facts.sessions.map((one, at) => (
                  <li key={at} className="flex gap-4 py-2"><span className="shrink-0 font-mono tabular-nums">{one.from}</span><span className="min-w-0 break-words">{one.title}<span className="text-[#54514C]">{[facts.start_date !== facts.deadline && daysOut(one.day), one.place].filter(Boolean).map((text) => `, ${text}`).join('')}</span></span></li>
                ))}
              </ul>
            </Part>
          )}
          {(facts.places.length > 0 || facts.borrowed.length > 0) && (
            <Part id="larder" title="Places and things">
              <ul className={ROWS}>
                {facts.places.map((one, at) => <li key={`p${at}`} className="py-2 break-words">{one.place}<span className="text-[#54514C]">{one.stage === 'confirmed' ? ', booked' : one.stage === 'declined' ? ', was not available' : ', never confirmed'}{one.capacity && `, for ${one.capacity}`}{one.access && `. ${one.access}`}</span></li>)}
                {facts.borrowed.map((one, at) => <li key={`b${at}`} className="py-2 break-words">{one.quantity > 1 && `${one.quantity} `}{one.item}<span className="text-[#54514C]">, from {one.lender}</span></li>)}
              </ul>
            </Part>
          )}
          <Comparison book={desk.data!} recipe={recipe} holder={club.me.keys.includes('till')} />
        </div>
      </div>
      {open === 'again' && <StartAgain desk={desk} recipe={recipe} onClose={close} />}
      {open === 'review' && <ReviewForm desk={desk} recipe={recipe} onClose={close} />}
      {open === 'report' && <Report recipe={recipe} onClose={close} />}
    </>
  );
}

const useSpent = (holder: boolean) => {
  const { till } = useTill(holder);
  if (!holder || !till?.holder) return undefined;
  const groups = budgets(till);
  return (project: string) => formatPaise(groups.find((one) => one.project === project)?.spent ?? 0);
};

function Comparison({ book, recipe, holder }: { book: RecipeBook; recipe: Recipe; holder: boolean }) {
  const others = book.recipes.filter((one) => one.id !== recipe.id);
  // The event it came from, or one made from it, is what people want to compare first
  const parent = book.lineage.find((one) => one.id === recipe.project_id)?.made_from;
  const children = book.lineage.filter((one) => one.made_from === recipe.id).map((one) => one.id);
  const likely = others.find((one) => one.id === parent || children.includes(one.project_id)) ?? others.find((one) => one.facts.category === recipe.facts.category) ?? others[0];
  const [chosen, setChosen] = useState<string | null>(null);
  const spent = useSpent(holder);
  const other = others.find((one) => one.id === chosen) ?? likely;
  if (!other) return null;
  return (
    <Part id="compare" title="Next to another year">
      <select aria-label="Compare with" value={other.id} onChange={(event) => setChosen(event.target.value)} className={`${FIELD_CLASS} mb-3`}>
        {others.map((one) => <option key={one.id} value={one.id}>{one.facts.name}, {one.facts.deadline.slice(0, 4)}</option>)}
      </select>
      <table className="w-full table-fixed text-left text-sm">
        <thead><tr className="border-b border-[#292827]"><td /><th scope="col" className="py-2 pr-2 font-semibold break-words">This one, {recipe.facts.deadline.slice(0, 4)}</th><th scope="col" className="py-2 font-semibold break-words">{other.facts.name}, {other.facts.deadline.slice(0, 4)}</th></tr></thead>
        <tbody className="divide-y divide-dashed divide-[#292827]/25">
          {compare(recipe, other, spent).map((row) => <tr key={row.label} className="align-top"><th scope="row" className="py-2 pr-2 font-normal text-[#54514C]">{row.label}</th><td className="py-2 pr-2 break-words">{row.values[0]}</td><td className="py-2 break-words">{row.values[1]}</td></tr>)}
        </tbody>
      </table>
    </Part>
  );
}

/** One page for the college. Names of leads only, and money only if a key holder ticks it. */
function Report({ recipe, onClose }: { recipe: Recipe; onClose: () => void }) {
  const holder = useClub()!.me.keys.includes('till');
  const club = useKitchenStore((state) => state.workspace.name);
  const spent = useSpent(holder);
  const [money, setMoney] = useState(false);
  const { facts } = recipe;
  const lines: Array<[string, string]> = [
    ['Date', when(facts)],
    ...(facts.location ? [['Place', facts.location] as [string, string]] : []),
    ['People who came', recipe.serves === null ? 'Not counted' : String(recipe.serves)],
    ...(facts.leads.length > 0 ? [['Led by', facts.leads.join(', ')] as [string, string]] : []),
    ...(money && spent ? [['Spent', spent(recipe.project_id)] as [string, string]] : []),
  ];
  const told = [['What went well', recipe.went_well], ['What we will change', recipe.next_time]].filter(([, text]) => text);
  const text = [facts.name, club, '', ...lines.map(([label, value]) => `${label}: ${value}`), ...(facts.description ? ['', facts.description] : []),
    ...(facts.sessions.length > 0 ? ['', 'Programme', ...facts.sessions.map((one) => `${one.from}  ${one.title}${one.place && `, ${one.place}`}`)] : []), ...told.flatMap(([label, value]) => ['', label, value])].join('\n');
  return (
    <Modal open onClose={onClose} title="Report for the college" subtitle="Only what is on the page below. What went wrong stays in the Recipe Book." maxWidthClass="max-w-2xl">
      {holder && (
        <label className="no-print mb-4 flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" checked={money} onChange={(event) => setMoney(event.target.checked)} className="h-5 w-5 accent-[#C83E32]" />
          Include what it cost
        </label>
      )}
      <article className="print-sheet border border-[#292827]/40 bg-white px-5 py-6 sm:px-8">
        <p className="text-sm text-[#54514C]">{club}</p>
        <h3 className="mt-1 font-editorial text-3xl break-words">{facts.name}</h3>
        {facts.description && <p className="mt-2 break-words whitespace-pre-line">{facts.description}</p>}
        <dl className="mt-4 divide-y divide-[#292827]/20 border-y border-[#292827] text-sm">
          {lines.map(([label, value]) => <div key={label} className="grid grid-cols-[9rem_1fr] gap-x-4 py-2"><dt className="font-semibold">{label}</dt><dd className="min-w-0 break-words">{value}</dd></div>)}
        </dl>
        {facts.sessions.length > 0 && (
          <>
            <h4 className="mt-5 font-semibold">Programme</h4>
            <ul className="text-sm">{facts.sessions.map((one, at) => <li key={at} className="flex gap-4 py-1"><span className="shrink-0 tabular-nums">{one.from}</span><span className="min-w-0 break-words">{one.title}{one.place && `, ${one.place}`}</span></li>)}</ul>
          </>
        )}
        {told.map(([label, value]) => <div key={label} className="mt-5"><h4 className="font-semibold">{label}</h4><p className="text-sm break-words whitespace-pre-line">{value}</p></div>)}
      </article>
      <DialogActions>
        <Button variant="outline" size="sm" leftIcon={<Copy className="h-3.5 w-3.5" />} onClick={() => void copied(text)}>Copy as text</Button>
        <Button size="sm" leftIcon={<Printer className="h-3.5 w-3.5" />} onClick={() => window.print()}>Print or save as PDF</Button>
      </DialogActions>
    </Modal>
  );
}
