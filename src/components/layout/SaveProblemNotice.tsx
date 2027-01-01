import { useEffect } from 'react';
import { AlertTriangle, Download, RefreshCw } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { useKitchenStore } from '@/store/useKitchenStore';
import type { SaveProblem } from '@/store/kitchenKeeper';
import { downloadTextFile } from '@/utils/download';
import { buildWorkspaceExportJson } from '@/utils/exportImport';
import { STORAGE_VERSION } from '@/utils/validation';

const REASON: Record<SaveProblem, string> = {
  full: 'This browser has no room left for the kitchen.',
  blocked: 'This browser is not letting the kitchen save anything.',
  'other-tab':
    'Another tab saved this kitchen while this one could not. Saving now would erase its changes.',
};

/** Shown for as long as changes are not being saved. It must never be possible to miss this. */
export function SaveProblemNotice() {
  const problem = useKitchenStore((state) => state.saveProblem);
  const retrySave = useKitchenStore((state) => state.retrySave);
  const workspace = useKitchenStore((state) => state.workspace);
  const projects = useKitchenStore((state) => state.projects);
  const orders = useKitchenStore((state) => state.orders);
  const crew = useKitchenStore((state) => state.crew);
  const activity = useKitchenStore((state) => state.activity);
  const templates = useKitchenStore((state) => state.templates);
  const nextTicketNumber = useKitchenStore((state) => state.nextTicketNumber);
  const selectedProjectId = useKitchenStore((state) => state.selectedProjectId);

  useEffect(() => {
    if (!problem) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [problem]);

  if (!problem) return null;

  const handleDownload = () =>
    downloadTextFile(
      `order-up-${workspace.id || 'workspace'}-unsaved.json`,
      buildWorkspaceExportJson({
        version: STORAGE_VERSION,
        workspace,
        projects,
        orders,
        crew,
        activity,
        templates,
        nextTicketNumber,
        selectedProjectId,
      }),
    );

  return (
    <section
      role="alert"
      className="no-print sticky top-2 z-30 mb-6 rounded-[6px] border border-[#C83E32] bg-[#F7E1DE] p-4 text-sm text-[#292827] shadow-[3px_3px_0px_#292827]"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#C83E32]" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Your latest changes are not saved</p>
          <p className="mt-1 text-xs leading-relaxed text-[#54514C]">
            {REASON[problem]} They will be lost if you close or reload this tab. Download a copy now;
            you can bring it back from Settings, under Import.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={handleDownload}
            >
              Download a copy
            </Button>
            {problem !== 'other-tab' && (
              <Button
                variant="outline"
                size="sm"
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={retrySave}
              >
                Try saving again
              </Button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
