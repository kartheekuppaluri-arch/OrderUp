import { useState, type FormEvent } from 'react';
import { ExternalLink, QrCode } from 'lucide-react';
import { toast } from 'sonner';
import type { Project } from '@/types';
import { Button } from '@/components/shared/Button';
import { ERROR_CLASS, FIELD_CLASS, LABEL_CLASS } from '@/components/shared/fieldStyles';
import { useKitchenStore } from '@/store/useKitchenStore';
import { normaliseWebLink, registrationSchema } from '@/utils/validation';

interface RegistrationTabProps {
  project: Project;
  canEdit: boolean;
  onGenerate: () => void;
}

export function RegistrationTab({ project, canEdit, onGenerate }: RegistrationTabProps) {
  const updateProject = useKitchenStore((state) => state.updateProject);
  const saved = project.registration;
  const [url, setUrl] = useState(saved?.url ?? '');
  const [instructions, setInstructions] = useState(saved?.instructions ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  /** Saves what is in the form. False when something needs fixing first. */
  const save = (): boolean => {
    setErrors({});
    if (!url.trim() && !instructions.trim()) {
      if (saved) updateProject(project.id, { registration: undefined });
      return true;
    }
    const parsed = registrationSchema.safeParse({ url, instructions: instructions.trim() || undefined });
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message])));
      return false;
    }
    const link = normaliseWebLink(parsed.data.url) ?? parsed.data.url;
    setUrl(link);
    if (link !== saved?.url || parsed.data.instructions !== saved?.instructions) {
      updateProject(project.id, { registration: { ...parsed.data, url: link } });
    }
    return true;
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (save()) toast.success(url.trim() ? 'Registration saved.' : 'Registration link removed.');
  };

  const handleGenerate = () => {
    if (!url.trim()) {
      setErrors({ url: 'Add the registration link first.' });
      return;
    }
    if (!canEdit || save()) onGenerate();
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {!canEdit && (
        <p className="text-sm text-[#54514C]">The event lead or an organiser changes these.</p>
      )}
      <div>
        <label htmlFor="registration-url" className={LABEL_CLASS}>
          Registration link
        </label>
        <input
          id="registration-url"
          type="url"
          inputMode="url"
          value={url}
          readOnly={!canEdit}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://forms.gle/your-form"
          aria-invalid={Boolean(errors.url)}
          className={FIELD_CLASS}
        />
        {errors.url && <p role="alert" className={ERROR_CLASS}>{errors.url}</p>}
        <p className="mt-1.5 text-xs text-[#54514C]">
          A Google Form, a sign-up page or any page about the event.
        </p>
      </div>

      <div>
        <label htmlFor="registration-instructions" className={LABEL_CLASS}>
          Instructions for the poster (optional)
        </label>
        <textarea
          id="registration-instructions"
          rows={2}
          value={instructions}
          readOnly={!canEdit}
          onChange={(event) => setInstructions(event.target.value)}
          placeholder="e.g. Register before Friday. Bring your college ID."
          aria-invalid={Boolean(errors.instructions)}
          className={FIELD_CLASS}
        />
        {errors.instructions && <p role="alert" className={ERROR_CLASS}>{errors.instructions}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-2.5 max-sm:[&>button]:w-full">
        <Button leftIcon={<QrCode className="h-4 w-4" />} onClick={handleGenerate}>
          Generate QR Code
        </Button>
        {canEdit && (
          <Button type="submit" variant="outline">
            Save
          </Button>
        )}
        {saved && (
          <a
            href={saved.url}
            target="_blank"
            rel="noopener noreferrer"
            className="tap inline-flex items-center gap-1.5 text-xs font-semibold text-[#B03227] hover:underline"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            Open the page
          </a>
        )}
      </div>
    </form>
  );
}
