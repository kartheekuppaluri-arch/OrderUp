import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Copy, Download } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Actions, Field, useSending } from '@/components/club/formParts';
import { QrCode } from '@/components/club/guests/QrCode';
import { useSignUps } from '@/components/club/guests/SignUpSection';
import { useDesk } from '@/components/club/useDesk';
import { PageHeader } from '@/components/layout/PageHeader';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { Button } from '@/components/shared/Button';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { EmptyState } from '@/components/shared/EmptyState';
import { FIELD_CLASS } from '@/components/shared/fieldStyles';
import { Modal } from '@/components/shared/Modal';
import { endDoorPass, loadGuests, makeDoorPass, removeGuest } from '@/data-layer/guests';
import { useClub } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';
import { formatShortDate, getTodayIsoDate } from '@/utils/dateUtils';
import { downloadTextFile, toFileSlug } from '@/utils/download';
import { guestSheet, type Guest } from '@/utils/guests';
import { dayOf, timeOf } from '@/utils/service';

const LIST = 'divide-y divide-dashed divide-[#292827]/25 border-y border-[#292827]/40';
const SMALL = 'min-h-8 cursor-pointer text-xs font-semibold text-[#B03227] underline max-lg:min-h-11';
const SHOWN = 100;

export function GuestsPage() {
  const { event = '' } = useParams();
  const path = useKitchenPath();
  const holds = useClub()!.me.keys.includes('guest_list');
  const project = useKitchenStore((state) => state.projects.find((one) => one.id === event));
  const load = useCallback(() => loadGuests(event), [event]);
  const desk = useDesk(load, 'guest_list', holds);
  const form = useSignUps(holds).data?.forms.find((one) => one.project_id === event);
  const [search, setSearch] = useState('');
  const [all, setAll] = useState(false);
  const [making, setMaking] = useState(false);
  const [removing, setRemoving] = useState<Guest | null>(null);
  const { reload } = desk;
  // Guests are not announced to the whole club, so this page looks by itself
  useEffect(() => {
    if (!holds) return;
    const timer = setInterval(() => document.visibilityState === 'visible' && void reload(), 15_000);
    return () => clearInterval(timer);
  }, [holds, reload]);

  if (!holds) return <EmptyState title="This needs the Guest list key" description="Names and addresses of guests are kept to a few people. The owner of the club can give you the key." />;
  const words = search.trim().toLowerCase();
  const guests = desk.data?.guests.filter((one) => !words || `${one.name} ${one.email} ${one.number}`.toLowerCase().includes(words)) ?? [];
  const questions = form?.questions ?? [];
  const inside = desk.data?.guests.filter((one) => one.in_at).length ?? 0;
  return (
    <div>
      <Link to={path(`/app/events/${event}`)} className="tap mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#54514C] hover:text-[#292827]">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        {project?.name ?? 'The event'}
      </Link>
      <PageHeader eyebrow="Guests" title="Guest list" description={form && project ? `Erased by itself ${form.keep_days} days after the event.` : undefined}
        actions={desk.data && desk.data.guests.length > 0 && (
          <Button variant="outline" leftIcon={<Download className="h-4 w-4" />} onClick={() => {
            downloadTextFile(`guests-${toFileSlug(project?.name ?? 'event')}-${getTodayIsoDate()}.csv`, guestSheet(desk.data!, questions), 'text/csv;charset=utf-8');
            toast('This file is not erased by itself. Delete it when you no longer need it.', { duration: 8000 });
          }}>Spreadsheet</Button>
        )} />
      {desk.problem && <p role="alert" className="mb-5 border-l-2 border-[#C83E32] pl-3 text-sm">{desk.problem} <button type="button" className={SMALL} onClick={() => void desk.reload()}>Try again</button></p>}
      {!desk.data && !desk.problem && <p role="status" className="text-sm text-[#54514C]">Opening the list</p>}
      {desk.data && (
        <div className="grid gap-x-12 gap-y-9 lg:grid-cols-[3fr_2fr]">
          <section className="min-w-0" aria-label="Guests">
            <p className="mb-3 text-sm">{form && `${form.going} with a place, ${form.waiting} waiting, `}{inside} inside{desk.data.cancelled > 0 && `, ${desk.data.cancelled} cancelled and erased`}.</p>
            {desk.data.guests.length > 5 && (
              <input type="search" aria-label="Search guests" placeholder="Search guests" value={search} onChange={(change) => setSearch(change.target.value)} className={`${FIELD_CLASS} mb-3 max-w-sm`} />
            )}
            {desk.data.guests.length === 0 ? <p className="text-sm text-[#54514C]">Nobody has signed up yet.</p> : (
              <ul className={LIST}>
                {guests.slice(0, all ? undefined : SHOWN).map((one) => (
                  <li key={one.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 py-2.5 text-sm">
                    <span className="w-8 shrink-0 font-mono text-xs text-[#54514C]">{one.number}</span>
                    <div className="min-w-0 flex-1 basis-48">
                      <p className="font-semibold break-words">{one.name}</p>
                      <p className="break-all text-[#54514C]">{one.email}</p>
                      {questions.filter(({ id }) => one.answers[id]).map(({ id, label }) => <p key={id} className="break-words">{label}: {one.answers[id]}</p>)}
                    </div>
                    <span className="text-xs">{one.in_at ? `Inside since ${timeOf(one.in_at)}` : one.state === 'waiting' ? 'Waiting' : 'Has a place'}</span>
                    <button type="button" className={SMALL} onClick={() => setRemoving(one)}>Remove<span className="sr-only"> {one.name}</span></button>
                  </li>
                ))}
              </ul>
            )}
            {!all && guests.length > SHOWN && <button type="button" className={SMALL} onClick={() => setAll(true)}>Show all {guests.length}</button>}
            {words && guests.length === 0 && <p className="text-sm text-[#54514C]">Nobody matches.</p>}
          </section>
          <section className="min-w-0" aria-labelledby="door-heading">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 id="door-heading" className="font-editorial text-2xl">The door</h2>
              <Button size="sm" onClick={() => setMaking(true)}>Make a door pass</Button>
            </div>
            {desk.data.passes.length === 0 ? <p className="text-sm text-[#54514C]">A door pass is a link for one phone. It scans tickets, shows one name at a time, and ends by itself. No login needed.</p> : (
              <ul className={LIST}>
                {desk.data.passes.map((one) => (
                  <li key={one.id} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5 text-sm">
                    <span className="min-w-0 break-words"><strong className="font-semibold">{one.label}</strong>, {one.scans} let in<span className="block text-xs text-[#54514C]">{one.ended ? 'Ended' : `Until ${formatShortDate(dayOf(one.expires_at))}, ${timeOf(one.expires_at)}`}</span></span>
                    {!one.ended && <button type="button" className={SMALL} onClick={() => void desk.act(() => endDoorPass(one.id), 'This pass no longer works.')}>End it now<span className="sr-only">: {one.label}</span></button>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
      {making && <PassForm project={event} onClose={() => { setMaking(false); void desk.reload(); }} />}
      <ConfirmationDialog open={removing !== null} onClose={() => setRemoving(null)} title={`Remove ${removing?.name}?`} description="Their ticket stops working, their details are erased for good, and the place goes to whoever waits longest. They are not told."
        confirmLabel="Remove and erase" onConfirm={() => void desk.act(() => removeGuest(removing!.id), 'Removed and erased.')} />
    </div>
  );
}

function PassForm({ project, onClose }: { project: string; onClose: () => void }) {
  const me = useClub()!.me.name;
  const [label, setLabel] = useState('');
  const [hours, setHours] = useState(4);
  const [link, setLink] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { busy, send } = useSending(() => {});
  if (link) {
    return (
      <Modal open onClose={onClose} title="The door pass" subtitle="Scan this with the phone at the door, or send the link. It is shown only now.">
        <QrCode text={link} label="The door pass as a QR code" className="mx-auto w-full max-w-60" />
        <div className="mt-4 flex flex-wrap justify-end gap-3">
          <Button variant="outline" size="sm" leftIcon={<Copy className="h-3.5 w-3.5" />} onClick={() => void navigator.clipboard.writeText(link).then(() => toast.success('Link copied.'), () => toast.error('Could not copy. Scan the code instead.'))}>Copy link</Button>
          <a href={link} target="_blank" rel="noreferrer"><Button size="sm">Use this phone</Button></a>
        </div>
      </Modal>
    );
  }
  return (
    <Modal open onClose={onClose} title="Who stands at the door?" subtitle="Anyone with this link can let people in until it ends. Make one for each phone.">
      <form noValidate className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        void send(async () => {
          try {
            const { token } = await makeDoorPass(project, label.trim() || me, hours);
            setLink(`${window.location.origin}/door#${token}`);
          } catch (error) {
            setProblem(error instanceof Error ? error.message : 'Something went wrong. Please try again.');
          }
          return false;
        });
      }}>
        <Field label="Name or place" error={problem ?? false}><input value={label} maxLength={80} placeholder={me} onChange={(event) => setLabel(event.target.value)} className={FIELD_CLASS} /></Field>
        <Field label="Works for">
          <select value={hours} onChange={(event) => setHours(Number(event.target.value))} className={FIELD_CLASS}>{[2, 4, 8, 12, 24, 48].map((one) => <option key={one} value={one}>{one} hours</option>)}</select>
        </Field>
        <Actions busy={busy} label="Make the pass" onClose={onClose} />
      </form>
    </Modal>
  );
}
