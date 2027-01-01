import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { LINK, noReview, ReviewFields, reviewOf, servesBad, useBook } from '@/components/club/close/parts';
import { useService } from '@/components/club/service/sections';
import { useTill } from '@/components/club/till/useTill';
import { PageHeader } from '@/components/layout/PageHeader';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { Button } from '@/components/shared/Button';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { EmptyState } from '@/components/shared/EmptyState';
import { FIELD_CLASS } from '@/components/shared/fieldStyles';
import { closeEvent } from '@/data-layer/recipes';
import { useClub, useRights } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';
import type { Order, Project } from '@/types';
import { formatShortDate } from '@/utils/dateUtils';

const LIST = 'divide-y divide-dashed divide-[#292827]/25 border-y border-[#292827]/40';

export function ClosePage() {
  const { event = '' } = useParams();
  const path = useKitchenPath();
  const rights = useRights();
  const project = useKitchenStore((state) => state.projects.find((one) => one.id === event));
  if (!project) return <EmptyState title="This event is not here" description="It may have been deleted, or the address is wrong." />;
  if (!rights.runs(project.id)) return <EmptyState title="The event lead closes an event" description="Ask the lead or an organiser. You can finish your own orders in the Kitchen." />;
  return (
    <div>
      <Link to={path(`/app/events/${event}`)} className="tap mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#54514C] hover:text-[#292827]">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        {project.name}
      </Link>
      <PageHeader eyebrow="Last orders" title={`Close ${project.name}`} description="Every open order is served, moved or scrapped. Then write the recipe for whoever does this next." />
      <LastOrders project={project} />
    </div>
  );
}

function LastOrders({ project }: { project: Project }) {
  const club = useClub()!;
  const path = useKitchenPath();
  const navigate = useNavigate();
  const orders = useKitchenStore((state) => state.orders);
  const open = orders.filter((one) => one.projectId === project.id && one.status !== 'served').sort((a, b) => (a.dueDate ?? '9').localeCompare(b.dueDate ?? '9'));
  const book = useBook();
  const loans = useService().data?.loans.filter((one) => one.project_id === project.id && !one.returned_on).length ?? 0;
  const holder = club.me.keys.includes('till');
  const { till } = useTill(holder);
  const bills = holder ? (till?.expenses.filter((one) => one.project_id === project.id && one.status === 'submitted').length ?? 0) : 0;
  const [draft, setDraft] = useState(noReview);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const done = book.data?.recipes.find((one) => one.project_id === project.id && !one.reopened_at);
  if (done) return <p>This event is closed. <Link to={path(`/app/recipes/${done.id}`)} className={LINK}>Read its recipe</Link></p>;

  const close = async () => {
    setTried(true);
    if (busy || open.length > 0 || servesBad(draft.serves)) return;
    setBusy(true);
    let recipe = '';
    const worked = await book.act(async () => { recipe = await closeEvent(project.id, reviewOf(draft)); }, `${project.name} is closed.`);
    await club.refresh();
    setBusy(false);
    if (worked) navigate(path(`/app/recipes/${recipe}`), { replace: true });
  };
  return (
    <div className="max-w-3xl space-y-10">
      <section aria-labelledby="open-heading">
        <h2 id="open-heading" className="mb-3 font-editorial text-2xl">{open.length === 0 ? 'Nothing is open' : `Still open (${open.length})`}</h2>
        {open.length === 0 ? <p className="text-sm text-[#54514C]">Every order is served or gone.</p> : <ul className={LIST}>{open.map((one) => <OpenOrder key={one.id} order={one} />)}</ul>}
      </section>
      {(loans > 0 || bills > 0) && (
        <section aria-labelledby="after-heading">
          <h2 id="after-heading" className="mb-2 font-editorial text-2xl">Does not end with the event</h2>
          <ul className="space-y-1 text-sm">
            {loans > 0 && <li>{loans} borrowed {loans === 1 ? 'thing is' : 'things are'} not back yet. <Link to={path('/app/borrowed')} className={LINK}>See what</Link></li>}
            {bills > 0 && <li>{bills} {bills === 1 ? 'expense waits' : 'expenses wait'} for an answer. <Link to={path('/app/till')} className={LINK}>Open the Till</Link></li>}
          </ul>
        </section>
      )}
      <form noValidate className="space-y-4" aria-labelledby="recipe-heading" onSubmit={(event) => { event.preventDefault(); void close(); }}>
        <h2 id="recipe-heading" className="font-editorial text-2xl">The recipe</h2>
        <p className="text-sm text-[#54514C]">Everyone in the club can read it, now and in later years. Orders, schedule, places and loans are kept with it by themselves.</p>
        <ReviewFields draft={draft} onChange={setDraft} tried={tried} />
        {tried && open.length > 0 && <p role="alert" className="text-sm font-medium text-[#B03227]">{open.length === 1 ? 'One order is' : `${open.length} orders are`} still open, at the top of this page.</p>}
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" loading={busy} disabled={club.unsent > 0}>Close the event</Button>
          {/* After the button, so that it does not move away under a finger */}
          <p role="status" className="text-sm">{club.unsent > 0 && 'Sending your last changes first.'}</p>
        </div>
      </form>
    </div>
  );
}

function OpenOrder({ order }: { order: Order }) {
  const rights = useRights();
  const people = useClub()!.people;
  const [scrapping, setScrapping] = useState(false);
  const { moveOrder, updateOrder, deleteOrder } = useKitchenStore((state) => state);
  const projects = useKitchenStore((state) => state.projects);
  const elsewhere = projects.filter((one) => one.id !== order.projectId && rights.runs(one.id) && one.status !== 'completed' && one.status !== 'archived');
  const who = people.find((one) => one.id === order.assigneeId)?.name;
  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3 text-sm">
      <div className="min-w-0 flex-1 basis-56">
        <p className="font-semibold break-words">{order.title}</p>
        <p className="text-[#54514C]">{[who ?? 'Nobody has it', order.dueDate && `due ${formatShortDate(order.dueDate)}`, order.isBlocked && "86'd"].filter(Boolean).join(' · ')}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => moveOrder(order.id, 'served')}>Served<span className="sr-only">: {order.title}</span></Button>
        {elsewhere.length > 0 && (
          <select aria-label={`Move ${order.title} to another event`} value="" onChange={(event) => updateOrder(order.id, { projectId: event.target.value })} className={`${FIELD_CLASS} w-auto max-w-44`}>
            <option value="">Move to</option>
            {elsewhere.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
          </select>
        )}
        <Button size="sm" variant="outline" onClick={() => setScrapping(true)}>Scrap<span className="sr-only">: {order.title}</span></Button>
      </div>
      <ConfirmationDialog open={scrapping} onClose={() => setScrapping(false)} title={`Scrap "${order.title}"?`} description="For work that nobody needs any more. It leaves the board for good, and the recipe only counts it."
        confirmLabel="Scrap it" onConfirm={() => deleteOrder(order.id)} />
    </li>
  );
}
