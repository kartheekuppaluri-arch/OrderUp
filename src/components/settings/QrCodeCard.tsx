import { useState } from 'react';
import { QrCode } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { Card } from '@/components/shared/Card';
import { QrCodeModal } from '@/components/events/QrCodeModal';

export function QrCodeCard() {
  const [open, setOpen] = useState(false);
  return (
    <Card variant="editorial" id="qr-code" className="scroll-mt-20 p-4 sm:p-6">
      <div className="flex items-center gap-2.5 border-b border-dashed border-[#292827]/20 pb-4">
        <QrCode className="h-4 w-4 text-[#C83E32]" aria-hidden="true" />
        <h2 className="font-editorial text-xl text-[#292827]">QR Codes</h2>
      </div>
      <p className="mt-4 text-sm leading-relaxed text-[#54514C]">
        Make a printable code for any link or short text. For an event&apos;s sign-up form, start from
        that project&apos;s Event details and the poster fills itself in.
      </p>
      <Button
        variant="outline"
        size="sm"
        className="mt-4"
        leftIcon={<QrCode className="h-3.5 w-3.5" />}
        onClick={() => setOpen(true)}
      >
        Make a QR Code
      </Button>
      <QrCodeModal open={open} onClose={() => setOpen(false)} />
    </Card>
  );
}
