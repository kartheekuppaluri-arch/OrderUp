import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { FIELD_CLASS } from '@/components/shared/fieldStyles';
import { Modal } from '@/components/shared/Modal';
import { changeReview, loadRecipes, startFrom, type Review } from '@/data-layer/recipes';
import { useClub } from '@/store/clubContext';
import type { Project } from '@/types';
import { shiftIsoDate } from '@/utils/schedule';
import type { Recipe, RecipeBook } from '@/utils/recipes';
import { Actions, Field, useSending } from '../formParts';
import { useDesk, type Desk } from '../useDesk';

export const useBook = (wanted = true) => useDesk(loadRecipes, null, wanted);
export const LINK = 'tap font-semibold text-[#B03227] underline';

export const noReview = { serves: '', went_well: '', went_badly: '', next_time: '' };
export type ReviewDraft = typeof noReview;
export const servesBad = (text: string) => text.trim() !== '' && !/^\d{1,6}$/.test(text.trim());
export const reviewOf = (draft: ReviewDraft): Review => ({
  serves: draft.serves.trim() ? Number(draft.serves) : null, went_well: draft.went_well.trim(), went_badly: draft.went_badly.trim(), next_time: draft.next_time.trim(),
});

export function ReviewFields({ draft, onChange, tried }: { draft: ReviewDraft; onChange: (next: ReviewDraft) => void; tried: boolean }) {
  const area = (key: 'went_well' | 'went_badly' | 'next_time', label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      <textarea rows={3} maxLength={4000} value={draft[key]} onChange={(event) => onChange({ ...draft, [key]: event.target.value })} className={FIELD_CLASS} />
    </Field>
  );
  return (
    <>
      <div className="max-w-40">
        <Field label="How many came?" error={tried && servesBad(draft.serves) && 'A whole number, or leave it empty.'}>
          <input inputMode="numeric" value={draft.serves} onChange={(event) => onChange({ ...draft, serves: event.target.value })} className={FIELD_CLASS} />
        </Field>
      </div>
      {area('next_time', 'What should the next crew do differently?', 'They read this first. One line each is plenty.')}
      {area('went_well', 'What went well?')}
      {area('went_badly', 'What went wrong or came late?', 'Write what happened, not who did it.')}
    </>
  );
}

export function ReviewForm({ desk, recipe, onClose }: { desk: Desk<RecipeBook>; recipe: Recipe; onClose: () => void }) {
  const [draft, setDraft] = useState<ReviewDraft>({ serves: recipe.serves === null ? '' : String(recipe.serves), went_well: recipe.went_well, went_badly: recipe.went_badly, next_time: recipe.next_time });
  const [tried, setTried] = useState(false);
  const { busy, send } = useSending(onClose);
  return (
    <Modal open onClose={onClose} title="Change the review" subtitle="The record of the event itself stays as it was on closing.">
      <form noValidate className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (!servesBad(draft.serves)) void send(() => desk.act(() => changeReview(recipe, reviewOf(draft)), 'Saved.'));
      }}>
        <ReviewFields draft={draft} onChange={setDraft} tried={tried} />
        <Actions busy={busy} label="Save" onClose={onClose} />
      </form>
    </Modal>
  );
}

const PARTS = [
  ['orders', 'Orders, checklists and what waits for what', 'Nobody has them yet, and their days move with the event.'],
  ['schedule', 'The run of show', 'At the same hours.'],
  ['places', 'The places', 'As ideas. Nothing is booked.'],
  ['budget', 'The planned budget', 'What was planned, not what was spent.'],
] as const;

/** A copy with new dates. The recipe is only read. */
export function StartAgain({ desk, recipe, onClose }: { desk: Desk<RecipeBook>; recipe: Recipe; onClose: () => void }) {
  const club = useClub()!;
  const path = useKitchenPath();
  const navigate = useNavigate();
  const { facts } = recipe;
  const [id] = useState(() => crypto.randomUUID());
  const [name, setName] = useState(facts.name);
  const [start, setStart] = useState('');
  const [left, setLeft] = useState<string[]>([]);
  const [tried, setTried] = useState(false);
  const { busy, send } = useSending(() => {});
  const parts = PARTS.filter(([part]) => part !== 'budget' || club.me.keys.includes('till'));
  const first = Math.min(...facts.orders.flatMap((one) => one.due_in ?? []), 0);
  return (
    <Modal open onClose={onClose} title={`Start again from ${facts.name}`} subtitle="Makes a new event. The recipe and the old event stay as they are.">
      <form noValidate className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (!name.trim() || !start) return;
        void send(async () => {
          const worked = await desk.act(() => startFrom(recipe.id, id, name.trim(), start, parts.map(([part]) => part).filter((part) => !left.includes(part))), `${name.trim()} is on the board.`);
          if (!worked) return false;
          await club.refresh();
          navigate(path(`/app/events/${id}`));
          return true;
        });
      }}>
        <Field label="Name" error={tried && !name.trim() && 'Give it a name.'}><input maxLength={80} value={name} onChange={(event) => setName(event.target.value)} className={FIELD_CLASS} /></Field>
        <Field label="First day of the event" error={tried && !start && 'Choose the day.'} hint={start && first < 0 ? `The first order is then due on ${shiftIsoDate(start, first)}.` : undefined}>
          <input type="date" value={start} onChange={(event) => setStart(event.target.value)} className={FIELD_CLASS} />
        </Field>
        <fieldset>
          <legend className="text-sm font-semibold">What comes along</legend>
          {parts.map(([part, label, hint]) => (
            <label key={part} className="flex min-h-11 items-start gap-3 py-1.5 text-sm">
              <input type="checkbox" checked={!left.includes(part)} onChange={(event) => setLeft(event.target.checked ? left.filter((one) => one !== part) : [...left, part])} className="mt-0.5 h-5 w-5 shrink-0 accent-[#C83E32]" />
              <span>{label}<span className="block text-xs text-[#54514C]">{hint}</span></span>
            </label>
          ))}
        </fieldset>
        <Actions busy={busy} label="Start the event" onClose={onClose} />
      </form>
    </Modal>
  );
}

/** On the event page: how it ended, where it came from, or the way to close it. */
export function Closing({ project, runs }: { project: Project; runs: boolean }) {
  const path = useKitchenPath();
  const { data } = useBook();
  if (!data) return null;
  const own = data.recipes.find((one) => one.project_id === project.id && !one.reopened_at);
  const from = data.recipes.find((one) => one.id === data.lineage.find((each) => each.id === project.id)?.made_from);
  return (
    <>
      {own && <p className="mb-6 border-l-2 border-[#22543A] pl-3 text-sm">Closed. <Link to={path(`/app/recipes/${own.id}`)} className={LINK}>Read its recipe</Link>{runs && '. To add work again, set its status back to Active under Edit.'}</p>}
      {from && !own && (
        <div className="mb-6 border-l-2 border-[#292827] pl-3 text-sm">
          <p>Started from the recipe of <Link to={path(`/app/recipes/${from.id}`)} className={LINK}>{from.facts.name}, {from.facts.deadline.slice(0, 4)}</Link>.</p>
          {from.next_time && <p className="mt-1 break-words whitespace-pre-line"><strong className="font-semibold">They told you:</strong> {from.next_time}</p>}
        </div>
      )}
      {!own && runs && project.status !== 'archived' && (
        <p className="mb-6 text-sm"><Link to={path(`/app/events/${project.id}/close`)} className={LINK}>Last orders: close this event</Link></p>
      )}
    </>
  );
}

export const copied = (text: string) => navigator.clipboard.writeText(text).then(() => toast.success('Copied.'), () => toast.error('Could not copy. Print it instead.'));
