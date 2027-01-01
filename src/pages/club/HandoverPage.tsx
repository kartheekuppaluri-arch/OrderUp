import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LINK } from '@/components/club/close/parts';
import { Actions, Field, useSending } from '@/components/club/formParts';
import { useDesk, type Desk } from '@/components/club/useDesk';
import { PageHeader } from '@/components/layout/PageHeader';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { Button } from '@/components/shared/Button';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { FIELD_CLASS } from '@/components/shared/fieldStyles';
import { Modal } from '@/components/shared/Modal';
import { answerKey, cancelHandover, editNote, finishHandover, loadHandovers, offerKey, startHandover } from '@/data-layer/recipes';
import { useClub, useRights } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';
import { formatShortDate } from '@/utils/dateUtils';
import { blockers, ENDS_BY_ITSELF, keyName, OWNERS_TO_GIVE, type Handover, type Handovers, type RingKey } from '@/utils/recipes';

const LIST = 'divide-y divide-dashed divide-[#292827]/25 border-y border-[#292827]/40';
const HEADING = 'font-editorial text-2xl';
const useEventName = () => {
  const projects = useKitchenStore((state) => state.projects);
  return (id: string | null) => projects.find((one) => one.id === id)?.name ?? 'a deleted event';
};

/** What somebody looks after, passed on one thing at a time and accepted by name. */
export function HandoverPage() {
  const club = useClub()!;
  const path = useKitchenPath();
  const { organiser } = useRights();
  const desk = useDesk(loadHandovers, null);
  const eventName = useEventName();
  const [starting, setStarting] = useState(false);
  const all = desk.data?.handovers ?? [];
  const open = all.filter((one) => !one.finished_at && !one.cancelled_at);
  const over = all.filter((one) => one.finished_at);
  const answer = async (key: string, yes: boolean) => {
    await desk.act(() => answerKey(key, yes), yes ? 'It is yours now.' : 'They are told that you cannot take it.');
    await club.refresh();
  };
  return (
    <div>
      <Link to={path('/app/people')} className="tap mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#54514C] hover:text-[#292827]">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        People & Access
      </Link>
      <PageHeader title="Handover" description="Everything a person looks after is on their ring. Each thing is offered to somebody, and is theirs once they accept it."
        actions={organiser && <Button onClick={() => setStarting(true)}>Start a handover</Button>} />
      {desk.problem && <p role="alert" className="mb-5 border-l-2 border-[#C83E32] pl-3 text-sm">{desk.problem} <Button variant="ghost" size="sm" onClick={() => void desk.reload()}>Try again</Button></p>}
      {!desk.data && !desk.problem && <p role="status" className="text-sm text-[#54514C]">Looking at the rings</p>}
      {desk.data && (
        <div className="max-w-3xl space-y-12">
          {desk.data.for_me.length > 0 && (
            <section aria-labelledby="offered-heading">
              <h2 id="offered-heading" className={`${HEADING} mb-2`}>Will you take this over?</h2>
              <ul className={LIST}>
                {desk.data.for_me.map((one) => (
                  <li key={one.id} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 py-3 text-sm">
                    <div className="min-w-0 flex-1 basis-56">
                      <p className="font-semibold break-words">{keyName(one, eventName(one.project_id))}</p>
                      <p className="break-words text-[#54514C]">From {desk.person(one.from_id)}.{one.note && ` "${one.note}"`}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => void answer(one.id, true)}>Accept<span className="sr-only">: {keyName(one, eventName(one.project_id))}</span></Button>
                      <Button size="sm" variant="outline" onClick={() => void answer(one.id, false)}>I cannot<span className="sr-only">: {keyName(one, eventName(one.project_id))}</span></Button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {open.map((one) => <Ring key={one.id} desk={desk} handover={one} />)}
          {open.length === 0 && desk.data.for_me.length === 0 && (
            <p className="text-sm text-[#54514C]">{organiser ? 'Nobody is handing over. Start one when the committee changes or somebody moves on.' : 'Nothing is waiting for you here. An organiser starts a handover.'}</p>
          )}
          {over.length > 0 && (
            <section aria-labelledby="past-heading">
              <h2 id="past-heading" className={`${HEADING} mb-2`}>Handed over</h2>
              <ul className={LIST}>
                {over.map((one) => (
                  <li key={one.id} className="py-2.5 text-sm">
                    <details>
                      <summary className="tap cursor-pointer"><strong className="font-semibold">{desk.person(one.from_id)}</strong>, {formatShortDate(one.finished_at!.slice(0, 10))}</summary>
                      <Passed desk={desk} handover={one} />
                      {one.note && <p className="mt-2 break-words whitespace-pre-line">{one.note}</p>}
                    </details>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
      {starting && <StartForm desk={desk} taken={open.map((one) => one.from_id)} onClose={() => setStarting(false)} />}
    </div>
  );
}

function Passed({ desk, handover }: { desk: Desk<Handovers>; handover: Handover }) {
  const eventName = useEventName();
  const passed = handover.keys.filter((one) => one.accepted_at);
  if (passed.length === 0) return null;
  return (
    <ul className="mt-2 space-y-1 text-sm">
      {passed.map((one) => <li key={one.id} className="break-words">{keyName({ kind: one.kind, how_many: one.moved }, eventName(one.project_id))}, now with <strong className="font-semibold">{desk.person(one.to_id)}</strong></li>)}
    </ul>
  );
}

function Ring({ desk, handover }: { desk: Desk<Handovers>; handover: Handover }) {
  const club = useClub()!;
  const path = useKitchenPath();
  const { organiser } = useRights();
  const [asking, setAsking] = useState<'finish' | 'stop' | null>(null);
  const [writing, setWriting] = useState(false);
  const who = desk.person(handover.from_id);
  const left = handover.ring.filter((one) => ENDS_BY_ITSELF.includes(one.kind));
  const stops = blockers(handover);
  const mayFinish = organiser && (left.length === 0 || club.me.role === 'owner');
  return (
    <section aria-label={`${who} hands over`}>
      <h2 className={HEADING}>{who} hands over</h2>
      <p className="mt-1 text-sm break-words whitespace-pre-line">{handover.note || <span className="text-[#54514C]">No note yet.</span>}</p>
      <button type="button" className={`${LINK} mb-3 cursor-pointer text-sm`} onClick={() => setWriting(true)}>{handover.note ? 'Change the note' : 'Write a note'}</button>
      {handover.ring.length === 0 ? <p className="text-sm">The ring is empty.</p> : (
        <ul className={LIST}>{handover.ring.map((one) => <OnTheRing key={`${one.kind}${one.project_id}`} desk={desk} handover={handover} ring={one} />)}</ul>
      )}
      <Passed desk={desk} handover={handover} />
      {organiser && (
        <div className="mt-5 space-y-3">
          {stops.length > 0 && (
            <div className="border-l-2 border-[#875C0C] pl-3 text-sm">
              <p className="font-semibold">Before it can finish</p>
              <ul>{stops.map((text) => <li key={text}>{text}</li>)}</ul>
              {handover.missing!.orders.slice(0, 5).map((one) => <Link key={one.id} to={path(`/app/kitchen?order=${one.id}`)} className={`${LINK} mr-4`}>{one.title}{one.offered && ' (offered)'}</Link>)}
            </div>
          )}
          {stops.length === 0 && !mayFinish && <p className="text-sm">Roles and keys end with this, so the owner finishes it.</p>}
          <div className="flex flex-wrap gap-3">
            <Button size="sm" disabled={stops.length > 0 || !mayFinish} onClick={() => setAsking('finish')}>Finish the handover</Button>
            <Button size="sm" variant="ghost" onClick={() => setAsking('stop')}>Stop it</Button>
          </div>
        </div>
      )}
      {writing && <NoteForm desk={desk} handover={handover} onClose={() => setWriting(false)} />}
      <ConfirmationDialog open={asking === 'finish'} onClose={() => setAsking(null)} title={`Has ${who} handed over everything?`} confirmLabel="Finish"
        description={`${left.length > 0 ? `Nobody took these, so they end now: ${left.map((one) => keyName(one)).join(', ')}. ` : ''}${who} stays in the club as a member until they leave.`}
        onConfirm={() => void desk.act(() => finishHandover(handover.id), `${who} has handed over everything.`).then(() => club.refresh())} />
      <ConfirmationDialog open={asking === 'stop'} onClose={() => setAsking(null)} title="Stop this handover?" confirmLabel="Stop it"
        description="What has been accepted stays with its new person. Open offers are taken back." onConfirm={() => void desk.act(() => cancelHandover(handover.id), 'Stopped.')} />
    </section>
  );
}

function OnTheRing({ desk, handover, ring }: { desk: Desk<Handovers>; handover: Handover; ring: RingKey }) {
  const club = useClub()!;
  const { organiser } = useRights();
  const eventName = useEventName();
  const [changing, setChanging] = useState(false);
  const offer = handover.keys.find((one) => !one.accepted_at && one.kind === ring.kind && one.project_id === ring.project_id);
  const name = keyName(ring, eventName(ring.project_id));
  const mayGive = organiser && (club.me.role === 'owner' || !OWNERS_TO_GIVE.includes(ring.kind));
  const people = club.people.filter((one) => one.status === 'active' && one.hasAccount && one.id !== handover.from_id);
  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3 text-sm">
      <div className="min-w-0 flex-1 basis-52">
        <p className="font-semibold break-words">{name}</p>
        <p className="text-[#54514C]">{offer ? `Offered to ${desk.person(offer.to_id)}, who has not answered yet` : ENDS_BY_ITSELF.includes(ring.kind) ? 'Ends with the handover if nobody takes it' : 'Needs somebody'}</p>
      </div>
      {mayGive && (offer && !changing
        ? <Button size="sm" variant="ghost" onClick={() => setChanging(true)}>Ask somebody else<span className="sr-only">: {name}</span></Button>
        : (
          <select aria-label={`Offer to somebody: ${name}`} value="" className={`${FIELD_CLASS} w-auto max-w-56`}
            onChange={(event) => { setChanging(false); void desk.act(() => offerKey(handover.id, ring.kind, ring.project_id, event.target.value), 'Offered. They find it under Today.'); }}>
            <option value="">Offer to</option>
            {people.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
          </select>
        ))}
      {organiser && !mayGive && <span className="text-xs text-[#54514C]">The owner passes this on</span>}
    </li>
  );
}

const NOTE_HINT = 'What only they know: who to call, where things are. Never a password. Accounts change hands in the service itself.';

function NoteForm({ desk, handover, onClose }: { desk: Desk<Handovers>; handover: Handover; onClose: () => void }) {
  const [note, setNote] = useState(handover.note);
  const { busy, send } = useSending(onClose);
  return (
    <Modal open onClose={onClose} title="Note for the next person" subtitle="Organisers read it, and everyone who is offered something from this ring.">
      <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void send(() => desk.act(() => editNote(handover.id, handover.note, note), 'Saved.')); }}>
        <Field label="Note" hint={NOTE_HINT}><textarea rows={6} maxLength={4000} value={note} onChange={(event) => setNote(event.target.value)} className={FIELD_CLASS} /></Field>
        <Actions busy={busy} label="Save" onClose={onClose} />
      </form>
    </Modal>
  );
}

function StartForm({ desk, taken, onClose }: { desk: Desk<Handovers>; taken: string[]; onClose: () => void }) {
  const club = useClub()!;
  const [id] = useState(() => crypto.randomUUID());
  const [from, setFrom] = useState('');
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const { busy, send } = useSending(onClose);
  return (
    <Modal open onClose={onClose} title="Who is handing over?" subtitle="Nothing changes hands until somebody accepts it.">
      <form noValidate className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (from) void send(() => desk.act(() => startHandover(club.id, from, id, note), 'Started. Now offer each thing to somebody.'));
      }}>
        <Field label="Person" error={tried && !from && 'Choose somebody.'}>
          <select value={from} onChange={(event) => setFrom(event.target.value)} className={FIELD_CLASS}>
            <option value="">Choose</option>
            {club.people.filter((one) => one.status === 'active' && !taken.includes(one.id)).map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
          </select>
        </Field>
        <Field label="Note for the next person (optional)" hint={NOTE_HINT}><textarea rows={4} maxLength={4000} value={note} onChange={(event) => setNote(event.target.value)} className={FIELD_CLASS} /></Field>
        <Actions busy={busy} label="Start" onClose={onClose} />
      </form>
    </Modal>
  );
}
