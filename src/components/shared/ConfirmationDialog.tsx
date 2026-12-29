import { AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './Button';

interface ConfirmationDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

export function ConfirmationDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = true,
}: ConfirmationDialogProps) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidthClass="max-w-md">
      <div className="flex items-start gap-3">
        <span
          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[5px] border ${
            destructive
              ? 'border-[#C83E32]/40 bg-[#F7E1DE] text-[#C83E32]'
              : 'border-[#292827]/25 bg-[#EAE0C8] text-[#292827]'
          }`}
          aria-hidden="true"
        >
          <AlertTriangle className="h-4 w-4" />
        </span>
        <p className="text-sm text-[#54514C] leading-relaxed">{description}</p>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
        <Button variant="outline" size="sm" onClick={onClose}>
          {cancelLabel}
        </Button>
        <Button
          variant={destructive ? 'destructive' : 'primary'}
          size="sm"
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
