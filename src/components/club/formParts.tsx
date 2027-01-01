import { useState, type ReactNode } from 'react';
import { Button } from '@/components/shared/Button';
import { ERROR_CLASS, FIELD_CLASS, LABEL_CLASS } from '@/components/shared/fieldStyles';
import { DialogActions } from '@/components/shared/Modal';
import { useKitchenStore } from '@/store/useKitchenStore';

export const AMOUNT = 'Write an amount in rupees, such as 450 or 1,250.50.';

export function Field({ label, error, hint, children }: { label: string; error?: string | false; hint?: string; children: ReactNode }) {
  return (
    <div>
      <label className="block">
        <span className={LABEL_CLASS}>{label}</span>
        {children}
      </label>
      {hint && !error && <p className="mt-1 text-xs text-[#54514C]">{hint}</p>}
      {error && <p role="alert" className={ERROR_CLASS}>{error}</p>}
    </div>
  );
}

export function EventChoice({ value, onChange, club = 'No event, for the club itself' }: { value: string; onChange: (id: string) => void; club?: string }) {
  const projects = useKitchenStore((state) => state.projects);
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)} className={FIELD_CLASS}>
      <option value="">{club}</option>
      {projects.map((project) => (
        <option key={project.id} value={project.id}>
          {project.name}
        </option>
      ))}
    </select>
  );
}

export const Money = ({ value, onChange }: { value: string; onChange: (text: string) => void }) => (
  <input inputMode="decimal" autoComplete="off" value={value} onChange={(event) => onChange(event.target.value)} className={`${FIELD_CLASS} font-mono`} />
);

export const Actions = ({ busy, label, onClose }: { busy: boolean; label: string; onClose: () => void }) => (
  <DialogActions>
    <Button variant="outline" size="sm" onClick={onClose}>
      Cancel
    </Button>
    <Button type="submit" size="sm" loading={busy}>
      {label}
    </Button>
  </DialogActions>
);

/** Sends once at a time, and closes only when it worked, so nothing typed is lost. */
export function useSending(onClose: () => void) {
  const [busy, setBusy] = useState(false);
  return {
    busy,
    send: async (work: () => Promise<boolean>) => {
      if (busy) return;
      setBusy(true);
      const worked = await work();
      setBusy(false);
      if (worked) onClose();
    },
  };
}
