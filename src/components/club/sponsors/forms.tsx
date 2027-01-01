import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { FIELD_CLASS } from '@/components/shared/fieldStyles';
import { Modal } from '@/components/shared/Modal';
import {
  addCompany, addContact, addPromise, addSponsorship, addTouch, changeCompany, changeContact, changePromise, changeSponsorship,
} from '@/data-layer/sponsors';
import { useClub } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';
import { getTodayIsoDate } from '@/utils/dateUtils';
import {
  similarCompany, STAGE_LABEL, STAGES, type Company, type Contact, type Sponsors, type Sponsorship, type SponsorPromise, type Stage,
} from '@/utils/sponsors';
import { parseRupees, plainRupees } from '@/utils/till';
import { Actions, AMOUNT, EventChoice, Field, Money, useSending } from '../formParts';
import type { Desk } from '../useDesk';

interface FormProps {
  desk: Desk<Sponsors>;
  onClose: () => void;
}
const useId_ = (known?: string) => useState(() => known ?? crypto.randomUUID())[0];

export function CompanyForm({ desk, company, onClose, onAdded }: FormProps & { company?: Company; onAdded?: (id: string) => void }) {
  const club = useClub()!;
  const path = useKitchenPath();
  const id = useId_(company?.id);
  const [name, setName] = useState(company?.name ?? '');
  const [industry, setIndustry] = useState(company?.industry ?? '');
  const [website, setWebsite] = useState(company?.website ?? '');
  const [notes, setNotes] = useState(company?.notes ?? '');
  const [tried, setTried] = useState(false);
  const { busy, send } = useSending(onClose);
  const twin = similarCompany(name, (desk.data?.companies ?? []).filter((one) => one.id !== id));
  const site = website.trim() && !/^https?:\/\//i.test(website.trim()) ? `https://${website.trim()}` : website.trim();
  const siteIsFine = site === '' || URL.canParse(site);
  return (
    <Modal open onClose={onClose} title={company ? `Change ${company.name}` : 'New company'}>
      <form noValidate className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (!name.trim() || !siteIsFine) return;
        const set = { name: name.trim(), industry: industry.trim(), website: site, notes: notes.trim() };
        void send(async () => {
          const worked = await desk.act(() => (company ? changeCompany(company, set) : addCompany(club.id, id, set)), company ? 'Saved.' : `${set.name} is in the book.`);
          if (worked) onAdded?.(id);
          return worked;
        });
      }}>
        <Field label="Name" error={tried && !name.trim() && 'Write the name.'}>
          <input value={name} maxLength={120} onChange={(event) => setName(event.target.value)} className={FIELD_CLASS} />
        </Field>
        {twin && (
          <p className="border-l-2 border-[#875C0C] pl-3 text-sm">
            You may have this one already:{' '}
            <Link to={path(`/app/sponsors/${twin.id}`)} className="tap font-semibold text-[#B03227] underline" onClick={onClose}>{twin.name}</Link>
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="What they do (optional)">
            <input value={industry} maxLength={80} placeholder="Drinks, software, printing" onChange={(event) => setIndustry(event.target.value)} className={FIELD_CLASS} />
          </Field>
          <Field label="Website (optional)" error={tried && !siteIsFine && 'This is not a web address.'}>
            <input value={website} inputMode="url" maxLength={290} onChange={(event) => setWebsite(event.target.value)} className={FIELD_CLASS} />
          </Field>
        </div>
        <Field label="Worth knowing (optional)">
          <textarea value={notes} rows={3} maxLength={2000} onChange={(event) => setNotes(event.target.value)} className={FIELD_CLASS} />
        </Field>
        <Actions busy={busy} label="Save" onClose={onClose} />
      </form>
    </Modal>
  );
}

export function ContactForm({ desk, company, contact, onClose }: FormProps & { company: Company; contact?: Contact }) {
  const club = useClub()!;
  const id = useId_(contact?.id);
  const [name, setName] = useState(contact?.name ?? '');
  const [role, setRole] = useState(contact?.role ?? '');
  const [email, setEmail] = useState(contact?.email ?? '');
  const [phone, setPhone] = useState(contact?.phone ?? '');
  const [tried, setTried] = useState(false);
  const { busy, send } = useSending(onClose);
  const mailIsFine = !email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  return (
    <Modal open onClose={onClose} title={contact ? 'Change contact' : `Someone at ${company.name}`}
      subtitle="Write down only what you need for the sponsorship, and remove it when you no longer do.">
      <form noValidate className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (!name.trim() || !mailIsFine) return;
        const set = { company_id: company.id, name: name.trim(), role: role.trim(), email: email.trim(), phone: phone.trim() };
        const { company_id: _, ...changed } = set;
        void send(() => desk.act(() => (contact ? changeContact(contact, changed) : addContact(club.id, id, set)), 'Saved.'));
      }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" error={tried && !name.trim() && 'Write the name.'}>
            <input value={name} maxLength={120} autoComplete="off" onChange={(event) => setName(event.target.value)} className={FIELD_CLASS} />
          </Field>
          <Field label="Role (optional)">
            <input value={role} maxLength={80} onChange={(event) => setRole(event.target.value)} className={FIELD_CLASS} />
          </Field>
          <Field label="Email (optional)" error={tried && !mailIsFine && 'This is not an email address.'}>
            <input type="email" value={email} maxLength={200} autoComplete="off" onChange={(event) => setEmail(event.target.value)} className={FIELD_CLASS} />
          </Field>
          <Field label="Phone (optional)">
            <input type="tel" value={phone} maxLength={40} autoComplete="off" onChange={(event) => setPhone(event.target.value)} className={FIELD_CLASS} />
          </Field>
        </div>
        <Actions busy={busy} label="Save" onClose={onClose} />
      </form>
    </Modal>
  );
}

const inRupees = (paise: number | null) => (paise === null ? '' : plainRupees(paise));

/** The fields follow the stage: an estimate before the yes, a pledge after it. */
export function SponsorshipForm({ desk, company, sponsorship, onClose }: FormProps & { company: Company; sponsorship?: Sponsorship }) {
  const club = useClub()!;
  const id = useId_(sponsorship?.id);
  const [stage, setStage] = useState<Stage>(sponsorship?.stage ?? 'idea');
  const [project, setProject] = useState(sponsorship?.project_id ?? '');
  const [tier, setTier] = useState(sponsorship?.package ?? '');
  const [estimate, setEstimate] = useState(inRupees(sponsorship?.estimated_paise ?? null));
  const [pledge, setPledge] = useState(inRupees(sponsorship?.pledged_paise ?? null));
  const [inKind, setInKind] = useState(sponsorship?.in_kind ?? '');
  const [expected, setExpected] = useState(sponsorship?.expected_on ?? '');
  const [owner, setOwner] = useState(sponsorship ? (sponsorship.owner_id ?? '') : club.me.id);
  const [step, setStep] = useState(sponsorship?.next_step ?? '');
  const [followUp, setFollowUp] = useState(sponsorship?.follow_up_on ?? '');
  const [reason, setReason] = useState(sponsorship?.lost_reason ?? '');
  const [tried, setTried] = useState(false);
  const { busy, send } = useSending(onClose);

  const pledged = stage === 'pledged';
  const estimateIs = estimate.trim() ? parseRupees(estimate) : null;
  const pledgeIs = pledge.trim() ? parseRupees(pledge) : null;
  const estimateBad = estimate.trim() !== '' && estimateIs === null;
  const pledgeBad = pledged && (pledge.trim() !== '' ? pledgeIs === null : !inKind.trim());
  const keyholders = club.people.filter((one) => one.status === 'active' && (one.role === 'owner' || one.keys.includes('sponsors') || one.id === owner));
  return (
    <Modal open onClose={onClose} title={sponsorship ? `${company.name}: where it stands` : `Ask ${company.name}`}>
      <form noValidate className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (estimateBad || pledgeBad) return;
        const set = {
          project_id: project || null, stage, package: tier.trim(), estimated_paise: estimateIs, pledged_paise: pledged ? pledgeIs : (sponsorship?.pledged_paise ?? null),
          in_kind: inKind.trim(), expected_on: expected || null, owner_id: owner || null, next_step: step.trim(), follow_up_on: followUp || null,
          lost_reason: stage === 'declined' ? reason.trim() : '',
        };
        void send(() => desk.act(() => (sponsorship ? changeSponsorship(sponsorship, set) : addSponsorship(club.id, id, { company_id: company.id, ...set })), 'Saved.'));
      }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Where it stands">
            <select value={stage} onChange={(event) => setStage(event.target.value as Stage)} className={FIELD_CLASS}>
              {STAGES.map((one) => <option key={one} value={one}>{STAGE_LABEL[one]}</option>)}
            </select>
          </Field>
          <Field label="Event"><EventChoice value={project} onChange={setProject} /></Field>
        </div>
        {pledged ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Pledged, in rupees" error={tried && pledgeBad && (pledge.trim() ? AMOUNT : 'Write the amount, or what they give instead.')}
                hint="Their word, not money you have. Money is written down in the Till when it arrives.">
                <Money value={pledge} onChange={setPledge} />
              </Field>
              <Field label="Expected by (optional)">
                <input type="date" value={expected} onChange={(event) => setExpected(event.target.value)} className={FIELD_CLASS} />
              </Field>
            </div>
            <Field label="Given in kind (optional)">
              <input value={inKind} maxLength={300} placeholder="200 cans of cola, prizes" onChange={(event) => setInKind(event.target.value)} className={FIELD_CLASS} />
            </Field>
          </>
        ) : stage === 'declined' ? (
          <Field label="Why not? (optional)" hint="Helps whoever thinks of asking again next year.">
            <input value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} className={FIELD_CLASS} />
          </Field>
        ) : (
          <Field label="Your estimate, in rupees (optional)" error={tried && estimateBad && AMOUNT} hint="Only a hope. It is never counted as money.">
            <Money value={estimate} onChange={setEstimate} />
          </Field>
        )}
        {stage !== 'declined' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Next step (optional)">
              <input value={step} maxLength={200} placeholder="Call about the contract" onChange={(event) => setStep(event.target.value)} className={FIELD_CLASS} />
            </Field>
            <Field label="Follow up on (optional)">
              <input type="date" value={followUp} onChange={(event) => setFollowUp(event.target.value)} className={FIELD_CLASS} />
            </Field>
            <Field label="Package (optional)">
              <input value={tier} maxLength={80} placeholder="Gold, title sponsor" onChange={(event) => setTier(event.target.value)} className={FIELD_CLASS} />
            </Field>
            <Field label="Who talks to them">
              <select value={owner} onChange={(event) => setOwner(event.target.value)} className={FIELD_CLASS}>
                <option value="">Nobody yet</option>
                {keyholders.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
              </select>
            </Field>
          </div>
        )}
        <Actions busy={busy} label="Save" onClose={onClose} />
      </form>
    </Modal>
  );
}

/** A promise is only as good as the order behind it, so there is always one. */
export function PromiseForm({ desk, sponsorship, promise, onClose }: FormProps & { sponsorship: Sponsorship; promise?: SponsorPromise }) {
  const id = useId_(promise?.id);
  const newOrder = useId_();
  const orders = useKitchenStore((state) => state.orders);
  const projects = useKitchenStore((state) => state.projects);
  const [text, setText] = useState(promise?.text ?? '');
  const [due, setDue] = useState(promise?.due_on ?? '');
  const [project, setProject] = useState(sponsorship.project_id ?? projects[0]?.id ?? '');
  const [order, setOrder] = useState(promise && orders.some((one) => one.id === promise.order_id) ? promise.order_id : '');
  const [proof, setProof] = useState(promise?.proof ?? '');
  const [tried, setTried] = useState(false);
  const { busy, send } = useSending(onClose);
  const choices = orders.filter((one) => one.id === order || ((!sponsorship.project_id || one.projectId === sponsorship.project_id) && one.status !== 'served'));
  const noPlace = !order && (promise !== undefined || !project);
  return (
    <Modal open onClose={onClose} title={promise ? 'Change promise' : 'What did you promise?'}>
      <form noValidate className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (!text.trim() || noPlace) return;
        void send(() => desk.act(() => promise
          ? changePromise(promise, { text: text.trim(), due_on: due || null, order_id: order, proof: proof.trim() })
          : addPromise(sponsorship.id, id, text.trim(), due || null, order || newOrder, order ? null : project),
          promise ? 'Saved.' : order ? 'Promised, and tied to that order.' : 'Promised. Its order is in the Kitchen.'));
      }}>
        <Field label="The promise" error={tried && !text.trim() && 'Write what was promised.'}>
          <input value={text} maxLength={200} placeholder="Logo on the stage banner" onChange={(event) => setText(event.target.value)} className={FIELD_CLASS} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="By when (optional)">
            <input type="date" value={due} onChange={(event) => setDue(event.target.value)} className={FIELD_CLASS} />
          </Field>
          <Field label="Order that keeps it" error={tried && noPlace && (promise ? 'Choose the order that keeps this promise.' : 'Plan an event first, so the order has a place.')}
            hint={order || promise ? undefined : 'Everyone in the crew sees this order, and only its name.'}>
            <select value={order} onChange={(event) => setOrder(event.target.value)} className={FIELD_CLASS}>
              <option value="">{promise ? 'Choose an order' : 'Make a new order'}</option>
              {choices.map((one) => <option key={one.id} value={one.id}>{one.ticketNumber} {one.title}</option>)}
            </select>
          </Field>
        </div>
        {!promise && !order && !sponsorship.project_id && projects.length > 0 && (
          <Field label="Event for the new order">
            <select value={project} onChange={(event) => setProject(event.target.value)} className={FIELD_CLASS}>
              {projects.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
            </select>
          </Field>
        )}
        {promise && (
          <Field label="Proof (optional)" hint="A link to the post, or where it can be seen. This goes into the report. Photos can be added on the page.">
            <input value={proof} maxLength={500} onChange={(event) => setProof(event.target.value)} className={FIELD_CLASS} />
          </Field>
        )}
        <Actions busy={busy} label={promise ? 'Save' : 'Promise it'} onClose={onClose} />
      </form>
    </Modal>
  );
}

export function TouchForm({ desk, company, onClose }: FormProps & { company: Company }) {
  const club = useClub()!;
  const id = useId_();
  const [body, setBody] = useState('');
  const [on, setOn] = useState(getTodayIsoDate());
  const [tried, setTried] = useState(false);
  const { busy, send } = useSending(onClose);
  return (
    <Modal open onClose={onClose} title={`Talked to ${company.name}`}>
      <form noValidate className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (body.trim() && on) void send(() => desk.act(() => addTouch(club.id, id, company.id, on, body.trim()), 'Written down.'));
      }}>
        <Field label="What was said?" error={tried && !body.trim() && 'Write a few words.'}>
          <textarea value={body} rows={4} maxLength={2000} onChange={(event) => setBody(event.target.value)} className={FIELD_CLASS} />
        </Field>
        <Field label="When" error={tried && !on && 'Choose a day.'}>
          <input type="date" value={on} max={getTodayIsoDate()} onChange={(event) => setOn(event.target.value)} className={FIELD_CLASS} />
        </Field>
        <Actions busy={busy} label="Write it down" onClose={onClose} />
      </form>
    </Modal>
  );
}
