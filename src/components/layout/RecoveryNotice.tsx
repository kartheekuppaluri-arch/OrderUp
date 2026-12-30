import { useState } from 'react';
import { AlertTriangle, Download } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { useKitchenStore } from '@/store/useKitchenStore';
import { downloadTextFile } from '@/utils/download';

/** Shown whenever a damaged save was found, until the user discards the preserved original. */
export function RecoveryNotice() {
  const recovery = useKitchenStore((state) => state.recovery);
  const discardRecovery = useKitchenStore((state) => state.discardRecovery);
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (!recovery) return null;

  const handleDownload = () => {
    recovery.copies.forEach((copy, index) => {
      downloadTextFile(`order-up-damaged-save-${index + 1}.json`, copy);
    });
  };

  return (
    <section
      role="alert"
      className="no-print mb-6 rounded-[6px] border border-[#C83E32] bg-[#F7E1DE]/70 p-4 text-sm text-[#292827]"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#C83E32]" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">
            {recovery.outcome === 'partial'
              ? 'Some of your saved workspace could not be read'
              : 'Your saved workspace could not be read'}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#54514C]">
            {recovery.outcome === 'partial'
              ? 'Everything readable was loaded.'
              : 'The demo workspace was loaded in its place.'}{' '}
            {recovery.preserved
              ? 'Your original save is kept separately in this browser and has not been changed.'
              : 'There was no room to keep a copy of your original save, so new changes are not being saved. Download the original, then discard it to resume saving.'}
          </p>

          {recovery.issues.length > 0 && (
            <details className="mt-2 text-xs">
              <summary className="cursor-pointer font-medium">
                What was affected ({recovery.issues.length})
              </summary>
              <ul className="mt-1.5 max-h-40 list-disc space-y-1 overflow-y-auto pl-5 text-[#54514C]">
                {recovery.issues.map((issue, index) => (
                  <li key={`${index}-${issue}`}>{issue}</li>
                ))}
              </ul>
            </details>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={handleDownload}
            >
              Download original save
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmOpen(true)}>
              Discard original
            </Button>
          </div>
        </div>
      </div>

      <ConfirmationDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={discardRecovery}
        title="Discard Original Save?"
        description="This permanently deletes the damaged original from this browser and keeps the workspace you see now. Download it first if you might need it."
        confirmLabel="Discard Original"
      />
    </section>
  );
}
