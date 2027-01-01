import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { PackageOpen, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/shared/Button';
import { Card } from '@/components/shared/Card';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { DialogActions, Modal } from '@/components/shared/Modal';
import { importKitchen, latestImport, undoImport, type ImportCounts } from '@/data-layer/clubs';
import { messageOf } from '@/data-layer/errors';
import { useClub, useRights } from '@/store/clubContext';
import { demoKitchen } from '@/store/useKitchenStore';
import { parseAndValidateImportJson } from '@/utils/exportImport';
import { prepareForClub, type PreparedKitchen } from '@/utils/moveIn';
import { STORAGE_VERSION } from '@/utils/validation';

const say = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const summary = (counts: ImportCounts) =>
  [
    say(counts.projects, 'project'),
    say(counts.orders, 'order'),
    say(counts.crew, 'chef'),
    say(counts.templates, 'template'),
  ].join(', ');

/** Brings a kitchen kept in a browser into the club, next to what is already there. */
export function MoveInCard() {
  const club = useClub()!;
  const { organiser } = useRights();
  const fileInput = useRef<HTMLInputElement>(null);
  const [prepared, setPrepared] = useState<(PreparedKitchen & { importId: string }) | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<Awaited<ReturnType<typeof latestImport>>>(null);
  const [undoing, setUndoing] = useState(false);

  useEffect(() => {
    if (organiser) latestImport(club.id).then(setLast, () => undefined); // only offers an undo
  }, [club.id, organiser]);

  if (!organiser) return null;

  const review = (data: Parameters<typeof prepareForClub>[0]) => {
    setProblem(null);
    // One number for this attempt, so pressing twice or trying again after a lost answer adds nothing
    setPrepared({ ...prepareForClub(data), importId: crypto.randomUUID() });
  };

  const handleBrowser = () => {
    demoKitchen.getState().catchUp();
    const { workspace, projects, orders, crew, activity, templates, nextTicketNumber, selectedProjectId } =
      demoKitchen.getState();
    review({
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
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const result = parseAndValidateImportJson(await file.text());
    if (result.ok) review(result.data);
    else setProblem(result.error);
  };

  const handleImport = async () => {
    if (!prepared) return;
    setBusy(true);
    setProblem(null);
    try {
      const counts = await importKitchen(club.id, prepared.importId, prepared.data);
      const total = counts.projects + counts.orders + counts.crew + counts.templates;
      toast.success(
        total > 0 ? `Moved in ${summary(counts)}.` : 'Everything in there was already in this club.',
      );
      setPrepared(null);
      setLast(await latestImport(club.id));
      await club.refresh();
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  const handleUndo = async () => {
    if (!last) return;
    try {
      await undoImport(last.id);
      toast.success('Took it back out.');
      setLast(await latestImport(club.id));
      await club.refresh();
    } catch (error) {
      setProblem(messageOf(error));
    }
  };

  return (
    <Card variant="editorial" className="p-4 sm:p-6">
      <h2 className="font-editorial text-xl text-[#292827]">Move a kitchen in</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-[#54514C]">
        Copy the kitchen you kept in this browser, or a file you exported, into this club. It is added
        to what is here. Nothing is replaced, and the original stays where it is.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3 max-sm:[&>button]:w-full">
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<PackageOpen className="h-3.5 w-3.5" />}
          onClick={handleBrowser}
        >
          From this browser
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          aria-label="Kitchen file to move in"
          className="hidden"
          onChange={(event) => void handleFile(event)}
        />
        <Button variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
          From a file
        </Button>
      </div>
      {last && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-[#292827]/25 pt-4 text-xs text-[#54514C]">
          <span>
            Last moved in {new Date(last.created_at).toLocaleDateString()}: {summary(last.counts)}.
          </span>
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<Undo2 className="h-3.5 w-3.5" />}
            onClick={() => setUndoing(true)}
          >
            Take it back out
          </Button>
        </div>
      )}
      {problem && !prepared && (
        <p role="alert" className="mt-3 text-xs font-medium text-[#B03227]">
          {problem}
        </p>
      )}

      <Modal
        open={prepared !== null}
        onClose={() => !busy && setPrepared(null)}
        title={`Move "${prepared?.data.workspace.name ?? ''}" in?`}
        subtitle="Look it over first. Nothing has been copied yet."
      >
        {prepared && (
          <div className="space-y-4 text-sm">
            <p>
              This adds {say(prepared.data.projects.length, 'project')},{' '}
              {say(prepared.data.orders.length, 'order')}, {say(prepared.data.crew.length, 'chef')} and{' '}
              {say((prepared.data.templates ?? []).filter((t) => !t.isStarter).length, 'template')}.
            </p>
            <ul className="list-disc space-y-1 pl-5 text-[#54514C]">
              <li>The chefs arrive as names without accounts. You invite each person to their name.</li>
              <li>
                Ticket numbers stay the same in an empty club. Otherwise orders get new numbers after the
                ones already here.
              </li>
              <li>You can take it back out until someone starts working on it.</li>
            </ul>
            {prepared.notes.length > 0 && (
              <div className="rounded-[4px] border border-[#C48A1E]/50 bg-[#F9EED6] p-3">
                <p className="font-semibold">Adjusted to fit ({prepared.notes.length})</p>
                <ul className="mt-1 max-h-40 list-disc space-y-1 overflow-y-auto pl-5 text-xs">
                  {prepared.notes.map((note, index) => (
                    <li key={index}>{note}</li>
                  ))}
                </ul>
              </div>
            )}
            {problem && (
              <p role="alert" className="text-xs font-medium text-[#B03227]">
                {problem} Nothing was copied. You can safely try again.
              </p>
            )}
            <DialogActions>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => setPrepared(null)}>
                Cancel
              </Button>
              <Button size="sm" loading={busy} onClick={() => void handleImport()}>
                Move it in
              </Button>
            </DialogActions>
          </div>
        )}
      </Modal>
      <ConfirmationDialog
        open={undoing}
        onClose={() => setUndoing(false)}
        onConfirm={() => void handleUndo()}
        title="Take it back out?"
        description="This removes everything that was moved in last from the club. It only works while nobody has changed any of it. The original in the browser or file is not touched."
        confirmLabel="Take it out"
      />
    </Card>
  );
}
