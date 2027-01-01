import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { Download, RotateCcw, Save, Settings, Upload } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/shared/Card';
import { useClub, useRights } from '@/store/clubContext';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { Button } from '@/components/shared/Button';
import { CalendarCard } from '@/components/settings/CalendarCard';
import { ClosedDatesCard } from '@/components/settings/ClosedDatesCard';
import { QrCodeCard } from '@/components/settings/QrCodeCard';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { useKitchenStore } from '@/store/useKitchenStore';
import { downloadTextFile } from '@/utils/download';
import { buildWorkspaceExportJson, parseAndValidateImportJson } from '@/utils/exportImport';
import { STORAGE_VERSION, workspaceFormSchema, type PersistedKitchenData } from '@/utils/validation';

/** `extra` is where a shared club puts its own way of moving in and its account. */
export function SettingsPage({ extra }: { extra?: ReactNode }) {
  const path = useKitchenPath();
  const inClub = useClub() !== null;
  const { organiser } = useRights();
  const workspace = useKitchenStore((state) => state.workspace);
  const projects = useKitchenStore((state) => state.projects);
  const orders = useKitchenStore((state) => state.orders);
  const crew = useKitchenStore((state) => state.crew);
  const activity = useKitchenStore((state) => state.activity);
  const templates = useKitchenStore((state) => state.templates);
  const nextTicketNumber = useKitchenStore((state) => state.nextTicketNumber);
  const selectedProjectId = useKitchenStore((state) => state.selectedProjectId);
  const updateWorkspace = useKitchenStore((state) => state.updateWorkspace);
  const resetDemoData = useKitchenStore((state) => state.resetDemoData);
  const importKitchenData = useKitchenStore((state) => state.importKitchenData);

  const [name, setName] = useState(workspace.name);
  const [description, setDescription] = useState(workspace.description);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [pendingImport, setPendingImport] = useState<PersistedKitchenData | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setName(workspace.name);
    setDescription(workspace.description);
  }, [workspace.name, workspace.description]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = workspaceFormSchema.safeParse({ name, description });
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    updateWorkspace(parsed.data);
    toast.success('Workspace settings saved.');
  };

  const handleExport = () => {
    const json = buildWorkspaceExportJson({
      version: STORAGE_VERSION,
      workspace,
      projects,
      orders,
      crew,
      activity,
      templates,
      nextTicketNumber,
      selectedProjectId,
    });

    downloadTextFile(`order-up-${workspace.id || 'workspace'}.json`, json);
    toast.success('Exported workspace JSON.');
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setImportError(null);
    try {
      const text = await file.text();
      const result = parseAndValidateImportJson(text);
      if (!result.ok) {
        setImportError(result.error);
        toast.error(result.error);
        return;
      }
      setPendingImport(result.data);
    } catch {
      const msg = 'Unable to read the selected file.';
      setImportError(msg);
      toast.error(msg);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Configuration"
        title="Settings"
        description="Your club's identity, holidays, calendar, QR codes and backups."
      />

      <div className="grid gap-6 max-w-3xl">
        <Card variant="editorial" className="p-4 sm:p-6">
          <div className="flex items-center gap-2.5 pb-4 border-b border-dashed border-[#292827]/20">
            <Settings className="h-4 w-4 text-[#C83E32]" aria-hidden="true" />
            <h2 className="font-editorial text-xl text-[#292827]">Workspace Identity</h2>
          </div>

          {!organiser && (
            <p className="mt-4 text-sm text-[#54514C]">Only an organiser changes the name and description.</p>
          )}
          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            <div>
              <label
                htmlFor="ws-name"
                className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1"
              >
                Organisation Name <span className="text-[#C83E32]">*</span>
              </label>
              <input
                id="ws-name"
                type="text"
                value={name}
                readOnly={!organiser}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827] focus:border-[#C83E32]"
              />
              {errors.name && <p role="alert" className="mt-1 text-xs font-medium text-[#B03227]">{errors.name}</p>}
            </div>

            <div>
              <label
                htmlFor="ws-description"
                className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1"
              >
                Description <span className="text-[#C83E32]">*</span>
              </label>
              <textarea
                id="ws-description"
                rows={3}
                value={description}
                readOnly={!organiser}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827] focus:border-[#C83E32]"
              />
              {errors.description && (
                <p role="alert" className="mt-1 text-xs font-medium text-[#B03227]">{errors.description}</p>
              )}
            </div>

            {organiser && (
            <div className="pt-2 flex justify-end">
              <Button
                type="submit"
                variant="primary"
                size="sm"
                leftIcon={<Save className="h-3.5 w-3.5" />}
              >
                Save Workspace
              </Button>
            </div>
            )}
          </form>
        </Card>

        <div className="mt-4">
          <h2 className="font-editorial text-2xl text-[#292827]">Event planning</h2>
          <p className="mt-1 text-sm leading-relaxed text-[#54514C]">
            These apply to every project. An event&apos;s own date, venue and sign-ups are on its card in{' '}
            <Link to={path('/app')} className="font-semibold text-[#B03227] underline">
              Overview
            </Link>
            .
          </p>
        </div>
        <fieldset disabled={!organiser} className="min-w-0">
          {!organiser && (
            <legend className="mb-2 text-sm text-[#54514C]">Only an organiser changes the closed dates.</legend>
          )}
          <ClosedDatesCard />
        </fieldset>
        <CalendarCard />
        <QrCodeCard />

        <Card variant="editorial" className="p-4 sm:p-6">
          <h2 className="font-editorial text-xl text-[#292827]">{inClub ? 'Take a copy' : <>Export &amp; Import Workspace</>}
          </h2>
          <p className="mt-1.5 text-sm text-[#54514C] leading-relaxed">
            {inClub
              ? 'Download this club as a file: its projects, orders, crew, templates and latest activity. It opens in the demo kitchen, or in another club.'
              : 'Download a versioned JSON backup of your workspace, projects, orders, crew, custom templates, and activity history—or import a previously exported file.'}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3 max-sm:[&>button]:w-full">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={handleExport}
            >
              Export Workspace JSON
            </Button>

            {!inClub && (
            <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              aria-label="Import workspace JSON file"
              className="hidden"
            />
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Upload className="h-3.5 w-3.5" />}
              onClick={() => fileInputRef.current?.click()}
            >
              Import Workspace JSON
            </Button>
            </>
            )}
          </div>

          {importError && (
            <p className="mt-3 text-xs font-medium text-[#C83E32]" role="alert">
              {importError}
            </p>
          )}
        </Card>

        {extra}

        {!inClub && (
        <Card variant="surface" className="p-4 sm:p-6">
          <h2 className="font-editorial text-xl text-[#292827]">Demo Workspace Data</h2>
          <p className="mt-1.5 text-sm text-[#54514C] leading-relaxed">
            All projects, orders, crew members, and activity history are saved locally in your
            browser. You can restore the original VIT Tech Collective demo workspace at any time.
          </p>
          <div className="mt-4">
            <Button
              variant="outline"
              size="sm"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={() => setConfirmResetOpen(true)}
            >
              Restore Demo Workspace
            </Button>
          </div>
        </Card>
        )}
      </div>

      <ConfirmationDialog
        open={Boolean(pendingImport)}
        onClose={() => setPendingImport(null)}
        onConfirm={() => {
          if (!pendingImport) return;
          importKitchenData(pendingImport);
          toast.success(`Imported workspace "${pendingImport.workspace.name}".`);
        }}
        title="Replace Current Workspace?"
        description={
          pendingImport
            ? `Importing "${pendingImport.workspace.name}" (${pendingImport.projects.length} project(s), ${pendingImport.orders.length} order(s), ${pendingImport.crew.length} chef(s)) will replace your current local workspace. ${
                pendingImport.templates
                  ? 'Your custom templates will be replaced by the ones in this backup.'
                  : 'This backup has no templates, so your current ones will be kept.'
              }`
            : ''
        }
        confirmLabel="Import & Replace"
        destructive={false}
      />

      <ConfirmationDialog
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          resetDemoData();
          toast.success('Restored the original VIT Tech Collective demo workspace.');
        }}
        title="Restore Demo Workspace?"
        description="This will replace your current projects, orders, crew members, closed dates, and activity history with the original demo dataset."
        confirmLabel="Restore Demo Data"
      />
    </div>
  );
}
