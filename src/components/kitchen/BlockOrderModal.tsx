import { useEffect, useState, type FormEvent } from 'react';
import { Ban } from 'lucide-react';
import { toast } from 'sonner';
import type { BlockedReason, Order } from '@/types';
import { DialogActions, Modal } from '@/components/shared/Modal';
import { Button } from '@/components/shared/Button';
import { useRetained } from '@/hooks/useRetained';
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

export function BlockOrderModal({ order: current, onClose }: BlockOrderModalProps) {
  const order = useRetained(current);
  const blockOrder = useKitchenStore((state) => state.blockOrder);
  const [reason, setReason] = useState<BlockedReason>('Waiting for approval');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!current) return;
    setReason(current.blockedReason ?? 'Waiting for approval');
    setNote(current.blockedNote ?? '');
  }, [current]);

  if (!order) return null;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    blockOrder(order.id, reason, note);
    toast.success(`Marked ${order.ticketNumber} as 86'd (blocked).`);
    onClose();
  };

  return (
    <Modal
      open={Boolean(current)}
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
            className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827] focus:border-[#C83E32]"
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
            className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827] focus:border-[#C83E32]"
          />
        </div>

        <DialogActions>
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
        </DialogActions>
      </form>
    </Modal>
  );
}
