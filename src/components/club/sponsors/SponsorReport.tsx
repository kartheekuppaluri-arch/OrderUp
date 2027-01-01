import { Copy, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/shared/Button';
import { DialogActions, Modal } from '@/components/shared/Modal';
import { useKitchenStore } from '@/store/useKitchenStore';
import { formatShortDate } from '@/utils/dateUtils';
import { receivedFor, sponsorReport, standingOf, type Company, type Sponsors, type Sponsorship } from '@/utils/sponsors';
import { formatPaise } from '@/utils/till';
import { Receipt } from '../till/Receipt';

/** One page for one sponsor: what they gave, what was promised, and what was done. Nothing internal. */
export function SponsorReport({ sponsors, company, sponsorship, event, onClose }: {
  sponsors: Sponsors;
  company: Company;
  sponsorship: Sponsorship;
  event: string;
  onClose: () => void;
}) {
  const club = useKitchenStore((state) => state.workspace.name);
  const orders = useKitchenStore((state) => state.orders);
  const project = useKitchenStore((state) => state.projects.find((one) => one.id === sponsorship.project_id));
  const promises = sponsors.promises.filter((one) => one.sponsorship_id === sponsorship.id);
  const received = receivedFor(sponsorship.id, sponsors.received);
  const photos = sponsors.files.filter((file) => file.sponsorship_id === sponsorship.id && file.promise_id && !file.path.endsWith('.pdf')).slice(0, 4);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sponsorReport({ club, company, sponsorship, event, promises, orders, received }));
      toast.success('Copied. Paste it into an email.');
    } catch {
      toast.error('Could not copy. Print it instead.');
    }
  };
  return (
    <Modal open onClose={onClose} title={`Report for ${company.name}`} subtitle="Only what is on the page below. No contacts, notes or other sponsors." maxWidthClass="max-w-2xl">
      <article className="print-sheet border border-[#292827]/40 bg-white px-5 py-6 sm:px-8">
        <p className="text-sm text-[#54514C]">{club}</p>
        <h3 className="mt-1 font-editorial text-3xl break-words">{event}</h3>
        {project && <p className="text-sm">{formatShortDate(project.deadline)}{project.location && `, ${project.location}`}</p>}
        <p className="mt-4">
          Report for <strong className="font-semibold">{company.name}</strong>
          {sponsorship.package && `, ${sponsorship.package}`}
        </p>
        {(received > 0 || sponsorship.in_kind) && (
          <p className="mt-1">With thanks for {[received > 0 && formatPaise(received), sponsorship.in_kind].filter(Boolean).join(' and ')}.</p>
        )}
        <h4 className="mt-5 border-b border-[#292827] pb-1 font-semibold">What we promised</h4>
        {promises.length === 0 ? <p className="mt-2 text-sm">Nothing was written down.</p> : (
          <ul className="divide-y divide-[#292827]/20 text-sm">
            {promises.map((promise) => {
              const kept = standingOf(promise, orders).state === 'kept';
              return (
                <li key={promise.id} className="grid grid-cols-[1fr_auto] gap-x-4 py-2">
                  <span className="min-w-0 break-words">{promise.text}{promise.proof && <span className="block text-xs text-[#54514C]">{promise.proof}</span>}</span>
                  <span className="font-semibold">{kept ? 'Done' : 'Not done yet'}</span>
                </li>
              );
            })}
          </ul>
        )}
        {photos.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-3">
            {photos.map((file) => <Receipt key={file.id} bucket="sponsors" path={file.path} label={file.name} />)}
          </div>
        )}
      </article>
      <DialogActions>
        <Button variant="outline" size="sm" leftIcon={<Copy className="h-3.5 w-3.5" />} onClick={() => void copy()}>Copy as text</Button>
        <Button size="sm" leftIcon={<Printer className="h-3.5 w-3.5" />} onClick={() => window.print()}>Print or save as PDF</Button>
      </DialogActions>
    </Modal>
  );
}
