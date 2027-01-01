import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { ERROR_CLASS, FIELD_CLASS } from '@/components/shared/fieldStyles';
import { Modal } from '@/components/shared/Modal';
import { addForm, changeForm } from '@/data-layer/guests';
import { useClub } from '@/store/clubContext';
import type { Project } from '@/types';
import type { GuestForm, Question, SignUps } from '@/utils/guests';
import { dayOf, timeOf } from '@/utils/service';
import { Actions, Field, useSending } from '../formParts';
import type { Desk } from '../useDesk';

type Draft = Omit<Question, 'options'> & { options: string };
const optionsOf = (one: Draft) => [...new Set(one.options.split(',').map((text) => text.trim()).filter(Boolean))];
const broken = (one: Draft) => !one.label.trim() || (one.kind === 'choice' && (optionsOf(one).length < 2 || optionsOf(one).length > 12));

export function FormEditor({ desk, project, form, onClose }: { desk: Desk<SignUps>; project: Project; form?: GuestForm; onClose: () => void }) {
  const club = useClub()!;
  const [capacity, setCapacity] = useState(String(form?.capacity ?? ''));
  const [waiting, setWaiting] = useState(form?.keeps_waiting_list ?? true);
  const [day, setDay] = useState(form?.closes_at ? dayOf(form.closes_at) : '');
  const [time, setTime] = useState(form?.closes_at ? timeOf(form.closes_at) : '');
  const [intro, setIntro] = useState(form?.intro ?? '');
  const [contact, setContact] = useState(form?.contact ?? '');
  const [keep, setKeep] = useState(form?.keep_days ?? 30);
  const [questions, setQuestions] = useState<Draft[]>(() => (form?.questions ?? []).map((one) => ({ ...one, options: one.options?.join(', ') ?? '' })));
  const [tried, setTried] = useState(false);
  const { busy, send } = useSending(onClose);
  const places = /^\d{1,4}$/.test(capacity.trim()) ? Number(capacity) : 0;
  const placesBad = places < 1 || places > 5000;
  const set = (at: number, part: Partial<Draft>) => setQuestions(questions.map((one, index) => (index === at ? { ...one, ...part } : one)));
  return (
    <Modal open onClose={onClose} title={form ? 'Change the sign-up' : 'Set up the sign-up'} subtitle="Name and email are always asked. Ask for more only if you will use it.">
      <form noValidate className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (placesBad || contact.trim().length < 3 || questions.some(broken)) return;
        const all = {
          capacity: places, keeps_waiting_list: waiting, closes_at: day ? new Date(`${day}T${time || '23:59'}`).toISOString() : null, intro: intro.trim(), contact: contact.trim(), keep_days: keep,
          questions: questions.map(({ id, label, kind, required, ...one }): Question => ({ id, label: label.trim(), kind, required: Boolean(required), ...(kind === 'choice' ? { options: optionsOf({ id, label, kind, ...one }) } : {}) })),
        };
        void send(() => desk.act(() => (form ? changeForm(form, all) : addForm(club.id, project.id, all)), form ? 'Saved.' : 'Ready. Look at it, then open it.'));
      }}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Places" error={tried && placesBad && 'A whole number, up to 5,000.'} hint={form && places > 0 && places < form.going ? `${form.going} people have a place already. They keep it.` : undefined}>
            <input inputMode="numeric" value={capacity} onChange={(event) => setCapacity(event.target.value)} className={FIELD_CLASS} />
          </Field>
          <Field label="Closes on (optional)"><input type="date" value={day} onChange={(event) => setDay(event.target.value)} className={FIELD_CLASS} /></Field>
          {day && <Field label="At (optional)"><input type="time" value={time} onChange={(event) => setTime(event.target.value)} className={FIELD_CLASS} /></Field>}
        </div>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" checked={waiting} onChange={(event) => setWaiting(event.target.checked)} className="h-5 w-5 accent-[#C83E32]" />
          Keep a waiting list when it is full
        </label>
        <Field label="A few words for guests (optional)"><textarea rows={3} maxLength={1000} value={intro} onChange={(event) => setIntro(event.target.value)} className={FIELD_CLASS} /></Field>
        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold">Your questions</legend>
          {questions.map((one, at) => (
            <div key={one.id} className="space-y-2 border-l-2 border-[#292827]/30 pl-3">
              <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
                <Field label={`Question ${at + 1}`}><input maxLength={200} value={one.label} onChange={(event) => set(at, { label: event.target.value })} className={FIELD_CLASS} /></Field>
                <Field label="Answered with">
                  <select value={one.kind} onChange={(event) => set(at, { kind: event.target.value as Question['kind'] })} className={FIELD_CLASS}>
                    <option value="text">a few words</option>
                    <option value="choice">one from a list</option>
                  </select>
                </Field>
              </div>
              {one.kind === 'choice' && <Field label="The list, with commas between"><input value={one.options} placeholder="Veg, Jain, Vegan" onChange={(event) => set(at, { options: event.target.value })} className={FIELD_CLASS} /></Field>}
              <div className="flex items-center gap-5 text-sm">
                <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={Boolean(one.required)} onChange={(event) => set(at, { required: event.target.checked })} className="h-5 w-5 accent-[#C83E32]" />Has to be answered</label>
                <button type="button" className="min-h-11 cursor-pointer font-semibold text-[#B03227] underline" onClick={() => setQuestions(questions.filter((other) => other !== one))}>Remove<span className="sr-only"> question {at + 1}</span></button>
              </div>
              {tried && broken(one) && <p role="alert" className={ERROR_CLASS}>{one.label.trim() ? 'Write 2 to 12 answers to choose from, with commas between them.' : 'Write the question.'}</p>}
            </div>
          ))}
          {questions.length < 8 && (
            <Button variant="outline" size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setQuestions([...questions, { id: crypto.randomUUID(), label: '', kind: 'text', options: '', required: false }])}>Add a question</Button>
          )}
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <Field label="Who answers questions about their details?" hint="Every guest sees this. An email address that someone reads." error={tried && contact.trim().length < 3 && 'Guests need someone to ask.'}>
            <input maxLength={200} value={contact} onChange={(event) => setContact(event.target.value)} className={FIELD_CLASS} />
          </Field>
          <Field label="Erase details after">
            <select value={keep} onChange={(event) => setKeep(Number(event.target.value))} className={FIELD_CLASS}>
              {[...new Set([7, 14, 30, 60, 90, keep])].sort((a, b) => a - b).map((days) => <option key={days} value={days}>{days} days</option>)}
            </select>
          </Field>
        </div>
        <Actions busy={busy} label="Save" onClose={onClose} />
      </form>
    </Modal>
  );
}
