import { useState, type ReactNode } from 'react';
import { ArrowLeft, Paperclip, Plus } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CompanyForm, ContactForm, PromiseForm, SponsorshipForm, TouchForm } from '@/components/club/sponsors/forms';
import { Amounts, LINK, LIST, StandingMark, useSponsors } from '@/components/club/sponsors/parts';
import { SponsorReport } from '@/components/club/sponsors/SponsorReport';
import { Receipt } from '@/components/club/till/Receipt';
import { PageHeader } from '@/components/layout/PageHeader';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { Button } from '@/components/shared/Button';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { EmptyState } from '@/components/shared/EmptyState';
import { messageOf } from '@/data-layer/errors';
import { addSponsorFile, forgetContact, remove, removeSponsorFile } from '@/data-layer/sponsors';
import { prepareReceipt } from '@/data-layer/till';
import { useClub } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';
import { formatShortDate } from '@/utils/dateUtils';
import { STAGE_LABEL, standingOf, type Company, type Contact, type Sponsors, type Sponsorship, type SponsorPromise } from '@/utils/sponsors';
import { NoKey, Trouble } from './SponsorsPage';

type Open =
  | { form: 'company' | 'touch' | 'new-sponsorship' }
  | { form: 'contact'; contact?: Contact }
  | { form: 'sponsorship' | 'report'; sponsorship: Sponsorship }
  | { form: 'promise'; sponsorship: Sponsorship; promise?: SponsorPromise }
  | { form: 'sure'; title: string; text: string; label: string; go: () => void };
const SMALL = 'min-h-8 cursor-pointer text-xs font-semibold text-[#B03227] underline max-lg:min-h-11';

export function SponsorPage() {
  const { company: id } = useParams();
  const holds = useClub()!.me.keys.includes('sponsors');
  const desk = useSponsors(holds);
  const path = useKitchenPath();
  if (!holds) return <NoKey />;
  const company = desk.data?.companies.find((one) => one.id === id);
  return (
    <div>
      <Link to={path('/app/sponsors')} className="tap mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#54514C] hover:text-[#292827]">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        The book
      </Link>
      <Trouble desk={desk} />
      {desk.data && (company
        ? <Dossier key={company.id} desk={desk} data={desk.data} company={company} />
        : <EmptyState title="This company is not in the book" description="It may have been removed, or the address is wrong." />)}
    </div>
  );
}

function Dossier({ desk, data, company }: { desk: ReturnType<typeof useSponsors>; data: Sponsors; company: Company }) {
  const navigate = useNavigate();
  const path = useKitchenPath();
  const projects = useKitchenStore((state) => state.projects);
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  const contacts = data.contacts.filter((one) => one.company_id === company.id);
  const sponsorships = data.sponsorships.filter((one) => one.company_id === company.id);
  const touches = data.touches.filter((one) => one.company_id === company.id);
  const history = data.history.filter((one) => one.about === company.id);
  const event = (one: Sponsorship) => projects.find((project) => project.id === one.project_id)?.name ?? (one.project_id ? 'A deleted event' : 'The whole club');

  return (
    <>
      <PageHeader eyebrow={company.industry || 'Company'} title={company.name} description={company.notes}
        actions={<>
          <Button variant="outline" onClick={() => setOpen({ form: 'company' })}>Edit</Button>
          <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setOpen({ form: 'touch' })}>We talked</Button>
        </>} />
      {company.website && (
        <p className="mb-6 text-sm"><a href={company.website} target="_blank" rel="noreferrer noopener" className={LINK}>{company.website.replace(/^https?:\/\//, '')}</a></p>
      )}
      <div className="grid gap-x-12 gap-y-9 lg:grid-cols-[3fr_2fr]">
        <div className="min-w-0 space-y-9">
          <Part title="Given and promised" action={<Button variant="outline" size="sm" onClick={() => setOpen({ form: 'new-sponsorship' })}>Ask for an event</Button>}>
            {sponsorships.length === 0 && <p className="text-sm text-[#54514C]">Nothing yet. Start with the event you want to ask them for.</p>}
            <div className="space-y-7">
              {sponsorships.map((one) => (
                <Deal key={one.id} desk={desk} data={data} sponsorship={one} event={event(one)} setOpen={setOpen} />
              ))}
            </div>
          </Part>
        </div>
        <div className="min-w-0 space-y-9">
          <Part title="People there" action={<Button variant="outline" size="sm" onClick={() => setOpen({ form: 'contact' })}>Add someone</Button>}>
            {contacts.length === 0 ? <p className="text-sm text-[#54514C]">Nobody is written down.</p> : (
              <ul className={LIST}>
                {contacts.map((one) => (
                  <li key={one.id} className="py-3 text-sm">
                    <p className="font-semibold break-words">{one.name}{one.role && <span className="font-normal text-[#54514C]">, {one.role}</span>}</p>
                    <p className="flex flex-wrap gap-x-4 break-all">
                      {one.email && <a href={`mailto:${one.email}`} className="tap underline">{one.email}</a>}
                      {one.phone && <a href={`tel:${one.phone.replaceAll(/[^\d+]/g, '')}`} className="tap underline">{one.phone}</a>}
                    </p>
                    <p className="flex gap-4">
                      <button type="button" className={SMALL} onClick={() => setOpen({ form: 'contact', contact: one })}>Change<span className="sr-only"> {one.name}</span></button>
                      <button type="button" className={SMALL} onClick={() => setOpen({
                        form: 'sure', title: `Forget ${one.name}?`, text: 'Their name and details are erased for good, not just hidden. Older backups may still hold them.', label: 'Forget them',
                        go: () => void desk.act(() => forgetContact(one.id), 'Forgotten.'),
                      })}>Forget<span className="sr-only"> {one.name}</span></button>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Part>
          <Part title="What was said">
            {touches.length === 0 ? <p className="text-sm text-[#54514C]">After each call or visit, write a line here. The next person will be glad.</p> : (
              <ul className="space-y-3">
                {touches.map((one) => (
                  <li key={one.id} className="border-l-2 border-[#292827]/25 pl-3 text-sm">
                    <p className="break-words whitespace-pre-line">{one.body}</p>
                    <p className="text-xs text-[#54514C]">{desk.person(one.author_id)}, {formatShortDate(one.happened_on)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Part>
          {history.length > 0 && (
            <details className="text-sm">
              <summary className="min-h-9 cursor-pointer font-semibold">Every change</summary>
              <ul className="mt-2 space-y-1.5 text-[#54514C]">
                {history.map((one) => <li key={one.id}>{one.text} <span className="text-xs">{desk.person(one.actor_id)}, {formatShortDate(one.at.slice(0, 10))}</span></li>)}
              </ul>
            </details>
          )}
          {sponsorships.length === 0 && (
            <button type="button" className={SMALL} onClick={() => setOpen({
              form: 'sure', title: `Remove ${company.name}?`, text: 'It leaves the book for everyone with the Sponsors key.', label: 'Remove company',
              go: () => void desk.act(() => remove('companies', company), 'Removed from the book.').then((worked) => worked && navigate(path('/app/sponsors'))),
            })}>Remove this company</button>
          )}
        </div>
      </div>

      {open?.form === 'company' && <CompanyForm desk={desk} company={company} onClose={close} />}
      {open?.form === 'touch' && <TouchForm desk={desk} company={company} onClose={close} />}
      {open?.form === 'contact' && <ContactForm desk={desk} company={company} contact={open.contact} onClose={close} />}
      {open?.form === 'new-sponsorship' && <SponsorshipForm desk={desk} company={company} onClose={close} />}
      {open?.form === 'sponsorship' && <SponsorshipForm desk={desk} company={company} sponsorship={open.sponsorship} onClose={close} />}
      {open?.form === 'promise' && <PromiseForm desk={desk} sponsorship={open.sponsorship} promise={open.promise} onClose={close} />}
      {open?.form === 'report' && <SponsorReport sponsors={data} company={company} sponsorship={open.sponsorship} event={event(open.sponsorship)} onClose={close} />}
      <ConfirmationDialog open={open?.form === 'sure'} onClose={close} title={open?.form === 'sure' ? open.title : ''} description={open?.form === 'sure' ? open.text : ''}
        confirmLabel={open?.form === 'sure' ? open.label : ''} onConfirm={() => open?.form === 'sure' && open.go()} />
    </>
  );
}

const Part = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => (
  <section>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-editorial text-2xl">{title}</h2>
      {action}
    </div>
    {children}
  </section>
);

function Deal({ desk, data, sponsorship, event, setOpen }: {
  desk: ReturnType<typeof useSponsors>; data: Sponsors; sponsorship: Sponsorship; event: string; setOpen: (open: Open) => void;
}) {
  const path = useKitchenPath();
  const orders = useKitchenStore((state) => state.orders);
  const promises = data.promises.filter((one) => one.sponsorship_id === sponsorship.id);
  const files = data.files.filter((one) => one.sponsorship_id === sponsorship.id);
  const papers = files.filter((one) => !one.promise_id);
  return (
    <section className="border border-[#292827] bg-[#FAF6EC] p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-editorial text-xl break-words">{event}</h3>
        <span className="rounded-[3px] border border-[#292827] px-2 py-0.5 text-xs font-semibold">{STAGE_LABEL[sponsorship.stage]}</span>
      </div>
      <p className="mt-1 text-sm"><Amounts sponsorship={sponsorship} received={data.received} /></p>
      <p className="mt-1 text-xs text-[#54514C]">
        {[sponsorship.package, sponsorship.owner_id && `${desk.person(sponsorship.owner_id)} talks to them`, sponsorship.expected_on && `money expected by ${formatShortDate(sponsorship.expected_on)}`,
          sponsorship.next_step, sponsorship.follow_up_on && `follow up on ${formatShortDate(sponsorship.follow_up_on)}`, sponsorship.lost_reason].filter(Boolean).join(' · ')}
      </p>
      {promises.length > 0 && (
        <ul className={`mt-4 ${LIST}`}>
          {promises.map((promise) => {
            const standing = standingOf(promise, orders);
            const proofs = files.filter((file) => file.promise_id === promise.id);
            return (
              <li key={promise.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 py-3 text-sm">
                <StandingMark state={standing.state} />
                <div className="min-w-0 flex-1 basis-52">
                  <p className="font-semibold break-words">{promise.text}</p>
                  <p className="text-xs break-words text-[#54514C]">
                    {standing.why}{promise.due_on && standing.state === 'open' && ` Promised for ${formatShortDate(promise.due_on)}.`}{promise.proof && ` Proof: ${promise.proof}`}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-4">
                    {orders.some((one) => one.id === promise.order_id) && <Link to={path(`/app/kitchen?order=${promise.order_id}`)} className={`${SMALL} inline-flex items-center`}>Open the order</Link>}
                    <button type="button" className={SMALL} onClick={() => setOpen({ form: 'promise', sponsorship, promise })}>Change<span className="sr-only"> {promise.text}</span></button>
                    <AddFile desk={desk} sponsorship={sponsorship.id} promise={promise.id} label="Add proof" />
                    <button type="button" className={SMALL} onClick={() => setOpen({
                      form: 'sure', title: 'Remove this promise?', text: 'The order stays in the Kitchen. Do this only if the sponsor agrees or it was never promised.', label: 'Remove promise',
                      go: () => void desk.act(() => remove('promises', promise), 'Promise removed.'),
                    })}>Remove<span className="sr-only"> {promise.text}</span></button>
                  </div>
                  <Files desk={desk} files={proofs} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Files desk={desk} files={papers} />
      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <Button variant="outline" size="sm" onClick={() => setOpen({ form: 'sponsorship', sponsorship })}>Where it stands</Button>
        {sponsorship.stage === 'pledged' && (
          <>
            <Button variant="outline" size="sm" onClick={() => setOpen({ form: 'promise', sponsorship })}>Promise something</Button>
            <Button variant="outline" size="sm" onClick={() => setOpen({ form: 'report', sponsorship })}>Report for them</Button>
          </>
        )}
        <AddFile desk={desk} sponsorship={sponsorship.id} promise={null} label="Add agreement" />
        {promises.length === 0 && (
          <button type="button" className={SMALL} onClick={() => setOpen({
            form: 'sure', title: 'Remove this?', text: 'What was planned with them for this event leaves the book.', label: 'Remove', go: () => void desk.act(() => remove('sponsorships', sponsorship), 'Removed.'),
          })}>Remove<span className="sr-only"> what is planned for {event}</span></button>
        )}
      </div>
    </section>
  );
}

function AddFile({ desk, sponsorship, promise, label }: { desk: ReturnType<typeof useSponsors>; sponsorship: string; promise: string | null; label: string }) {
  const club = useClub()!;
  const [busy, setBusy] = useState(false);
  return (
    <label className={`${SMALL} inline-flex items-center gap-1 focus-within:outline-2 focus-within:outline-[#C83E32]`}>
      <Paperclip className="h-3 w-3" aria-hidden="true" />
      {busy ? 'Sending' : label}
      <input type="file" accept="image/*,application/pdf" className="sr-only" disabled={busy} onChange={async (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        setBusy(true);
        try {
          const ready = await prepareReceipt(file);
          await desk.act(() => addSponsorFile(club.id, sponsorship, promise, ready, file.name.slice(0, 200)), 'The file is saved.');
        } catch (error) {
          toast.error(messageOf(error));
        }
        setBusy(false);
      }} />
    </label>
  );
}

/** Opened one at a time, when asked for, so a page with many photos stays light. */
function Files({ desk, files }: { desk: ReturnType<typeof useSponsors>; files: Sponsors['files'] }) {
  const [shown, setShown] = useState<string | null>(null);
  if (files.length === 0) return null;
  return (
    <ul className="mt-2 space-y-1 text-sm">
      {files.map((file) => (
        <li key={file.id}>
          <span className="flex flex-wrap items-center gap-x-4">
            <button type="button" aria-expanded={shown === file.id} className="tap min-w-0 cursor-pointer text-left break-all underline" onClick={() => setShown(shown === file.id ? null : file.id)}>{file.name}</button>
            <button type="button" className={SMALL} onClick={() => void desk.act(() => removeSponsorFile(file), 'File removed.')}>Remove<span className="sr-only"> {file.name}</span></button>
          </span>
          {shown === file.id && <div className="mt-2"><Receipt bucket="sponsors" path={file.path} label={file.name} /></div>}
        </li>
      ))}
    </ul>
  );
}
