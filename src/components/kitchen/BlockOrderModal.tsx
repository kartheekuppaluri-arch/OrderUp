import { useEffect, useState, type FormEvent } from 'react';
import { Ban } from 'lucide-react';
import { toast } from 'sonner';
import type { BlockedReason, Order } from '@/types';
import { Modal } from '@/components/shared/Modal';
import { Button } from '@/components/shared/Button';
import { useKitchenStore } from '@/store/useKitchenStore';

interface BlockOrderModalProps {
  order: Order | null;
  onClose: () => void;
}

const BLOCKED_REASONS: BlockedReason[] = [
  'Waiting for approval',
  'Missing resources',
  'Venue not confirmed',
  'Dependent task unfinished',
  'Waiting for external response',
  'Other',
];

export function BlockOrderModal({ order, onClose }: BlockOrderModalProps) {
  const blockOrder = useKitchenStore((state) => state.blockOrder);
  const [reason, setReason] = useState<BlockedReason>('Waiting for approval');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!order) return;
    setReason(order.blockedReason ?? 'Waiting for approval');
    setNote(order.blockedNote ?? '');
  }, [order]);

  if (!order) return null;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    blockOrder(order.id, reason, note);
    toast.success(`Marked ${order.ticketNumber} as 86'd (blocked).`);
    onClose();
  };

  return (
    <Modal
      open={Boolean(order)}
      onClose={onClose}
      title={`86 Order ${order.ticketNumber}`}
      subtitle={`Mark "${order.title}" as blocked until the obstacle is cleared.`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="block-reason"
            className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1"
          >
            Reason
          </label>
          <select
            id="block-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value as BlockedReason)}
            className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827] focus:border-[#C83E32] focus:outline-none"
          >
            {BLOCKED_REASONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="block-note"
            className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1"
          >
            Context Note (Optional)
          </label>
          <textarea
            id="block-note"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Waiting for Dean's office signature on hall booking..."
            className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827] focus:border-[#C83E32] focus:outline-none"
          />
        </div>

        <div className="pt-3 border-t border-dashed border-[#292827]/20 flex items-center justify-end gap-2.5">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="destructive"
            size="sm"
            leftIcon={<Ban className="h-3.5 w-3.5" />}
          >
            Mark 86&apos;d
          </Button>
        </div>
      </form>
    </Modal>
  );
}
