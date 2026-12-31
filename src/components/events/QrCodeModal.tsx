import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, Download, Info, Printer, QrCode } from 'lucide-react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import type { Project } from '@/types';
import { Button } from '@/components/shared/Button';
import { DialogActions, Modal } from '@/components/shared/Modal';
import { ERROR_CLASS, FIELD_CLASS, LABEL_CLASS } from '@/components/shared/fieldStyles';
import {
  DEFAULT_QR_STYLE,
  fetchQrSvg,
  generateQrCode,
  parseQrContent,
  qrColorProblem,
  type QrErrorCorrection,
  type QrStyle,
} from '@/services/qrService';
import { formatShortDate } from '@/utils/dateUtils';
import { downloadBlob, toFileSlug } from '@/utils/download';
import { DURATION, EASE_PAPER, useCalmMotion } from '@/utils/motion';

interface QrCodeModalProps {
  open: boolean;
  onClose: () => void;
  /** Fills in the link and poster from this event. Without it, the form starts empty. */
  project?: Project | null;
}

export function QrCodeModal({ open, onClose, project = null }: QrCodeModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="QR Code"
      subtitle={project ? `Registration for ${project.name}` : 'For a form, a page or any short text'}
    >
      <QrCodeForm project={project} />
    </Modal>
  );
}

interface MadeCode {
  imageUrl: string;
  image: Blob;
  checked: boolean;
  value: string;
  isLink: boolean;
  style: QrStyle;
}

const ERROR_LEVELS: Array<{ value: QrErrorCorrection; label: string }> = [
  { value: 'L', label: 'Low (7%), simplest code' },
  { value: 'M', label: 'Medium (15%)' },
  { value: 'Q', label: 'High (25%)' },
  { value: 'H', label: 'Highest (30%), survives wear' },
];

function QrCodeForm({ project }: { project: Project | null }) {
  const calm = useCalmMotion();
  const [content, setContent] = useState(project?.registration?.url ?? '');
  const [heading, setHeading] = useState(project?.name ?? '');
  const [instructions, setInstructions] = useState(project?.registration?.instructions ?? '');
  const [style, setStyle] = useState<QrStyle>(DEFAULT_QR_STYLE);
  const [made, setMade] = useState<MadeCode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [savingSvg, setSavingSvg] = useState(false);
  const requestId = useRef(0);

  const change = (updates: Partial<QrStyle>) => setStyle((current) => ({ ...current, ...updates }));
  const parsed = parseQrContent(content);
  const colorProblem = qrColorProblem(style);
  // The buttons below must never hand out a code that differs from the form
  const isCurrent =
    made !== null &&
    parsed.ok &&
    made.value === parsed.value &&
    JSON.stringify(made.style) === JSON.stringify(style);

  const generate = async () => {
    if (!parsed.ok || colorProblem) {
      setError(parsed.ok ? colorProblem : parsed.error);
      return;
    }
    requestId.current += 1;
    const id = requestId.current;
    setBusy(true);
    setError(null);
    const result = await generateQrCode(parsed.value, style);
    if (id !== requestId.current) return;
    setBusy(false);
    if (result.status === 'ok') {
      setMade({
        imageUrl: URL.createObjectURL(result.image),
        image: result.image,
        checked: result.checked,
        value: parsed.value,
        isLink: parsed.isLink,
        style,
      });
      return;
    }
    setMade(null);
    setError(
      result.status === 'unreadable'
        ? 'This code failed its scan test, so it was not kept. Try the standard colours or shorter text.'
        : 'The QR service could not be reached. Check your connection, then try again.',
    );
  };

  // Coming from an event, the link is already known: make the code straight away
  const generateRef = useRef(generate);
  useEffect(() => {
    if (project?.registration?.url) void generateRef.current();
    return () => {
      requestId.current += 1;
    };
  }, [project?.registration?.url]);

  useEffect(() => {
    const url = made?.imageUrl;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [made?.imageUrl]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!busy) void generate();
  };

  const fileName = `${toFileSlug(heading || 'registration')}-qr`;

  const handleSvg = async () => {
    if (!made) return;
    setSavingSvg(true);
    try {
      downloadBlob(`${fileName}.svg`, await fetchQrSvg(made.value, made.style));
      toast.success('Downloaded the SVG.');
    } catch {
      toast.error('The SVG could not be made right now. The PNG still works.');
    } finally {
      setSavingSvg(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div>
        <label htmlFor="qr-content" className={LABEL_CLASS}>
          Link or text
        </label>
        <textarea
          id="qr-content"
          rows={2}
          value={content}
          onChange={(event) => setContent(event.target.value)}
          placeholder="https://forms.gle/your-form"
          className={`${FIELD_CLASS} break-all`}
        />
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <div>
          <label htmlFor="qr-heading" className={LABEL_CLASS}>
            Event name
          </label>
          <input
            id="qr-heading"
            type="text"
            maxLength={80}
            value={heading}
            onChange={(event) => setHeading(event.target.value)}
            className={FIELD_CLASS}
          />
        </div>
        <div>
          <label htmlFor="qr-instructions" className={LABEL_CLASS}>
            Instructions (optional)
          </label>
          <input
            id="qr-instructions"
            type="text"
            maxLength={200}
            value={instructions}
            onChange={(event) => setInstructions(event.target.value)}
            className={FIELD_CLASS}
          />
        </div>
      </div>

      <details className="rounded-[4px] border border-[#292827]/20 bg-[#F5EEDC]/60">
        <summary className="flex min-h-11 cursor-pointer items-center px-3.5 text-sm font-semibold text-[#292827]">
          Change how it looks
        </summary>
        <div className="grid grid-cols-2 gap-3.5 px-3.5 pt-1 pb-4">
          <div>
            <label htmlFor="qr-color" className={LABEL_CLASS}>
              Code
            </label>
            <input
              id="qr-color"
              type="color"
              value={style.color}
              onChange={(event) => change({ color: event.target.value })}
              className="h-11 w-full cursor-pointer rounded-[5px] border border-[#292827]/30 bg-[#FAF6EC] p-1"
            />
          </div>
          <div>
            <label htmlFor="qr-background" className={LABEL_CLASS}>
              Background
            </label>
            <input
              id="qr-background"
              type="color"
              value={style.background}
              onChange={(event) => change({ background: event.target.value })}
              className="h-11 w-full cursor-pointer rounded-[5px] border border-[#292827]/30 bg-[#FAF6EC] p-1"
            />
          </div>
          <div>
            <label htmlFor="qr-size" className={LABEL_CLASS}>
              Image size
            </label>
            <select
              id="qr-size"
              value={style.size}
              onChange={(event) => change({ size: Number(event.target.value) })}
              className={FIELD_CLASS}
            >
              <option value={300}>300 px, chat</option>
              <option value={600}>600 px, flyer</option>
              <option value={1000}>1000 px, poster</option>
            </select>
          </div>
          <div>
            <label htmlFor="qr-margin" className={LABEL_CLASS}>
              Empty border
            </label>
            <select
              id="qr-margin"
              value={style.margin}
              onChange={(event) => change({ margin: Number(event.target.value) })}
              className={FIELD_CLASS}
            >
              <option value={4}>Standard</option>
              <option value={6}>Wide</option>
              <option value={8}>Extra wide</option>
            </select>
          </div>
          <div className="col-span-2">
            <label htmlFor="qr-ecc" className={LABEL_CLASS}>
              Damage it can survive
            </label>
            <select
              id="qr-ecc"
              value={style.errorCorrection}
              onChange={(event) => change({ errorCorrection: event.target.value as QrErrorCorrection })}
              className={FIELD_CLASS}
            >
              {ERROR_LEVELS.map((level) => (
                <option key={level.value} value={level.value}>
                  {level.label}
                </option>
              ))}
            </select>
          </div>
          {colorProblem && (
            <p role="alert" className={`col-span-2 ${ERROR_CLASS}`}>
              {colorProblem}
            </p>
          )}
        </div>
      </details>

      {!isCurrent && (
        <Button
          type="submit"
          loading={busy}
          leftIcon={<QrCode className="h-4 w-4" />}
          className="w-full"
        >
          {busy ? 'Making and testing the code' : made ? 'Update QR Code' : 'Generate QR Code'}
        </Button>
      )}
      {error && !busy && (
        <p role="alert" className={ERROR_CLASS}>
          {error}
        </p>
      )}

      {made && isCurrent && (
        <>
          <motion.div
            key={made.imageUrl}
            initial={calm ? false : { clipPath: 'inset(0% 0% 100% 0%)', y: -10 }}
            animate={{ clipPath: 'inset(0% 0% 0% 0%)', y: 0, transitionEnd: { clipPath: 'none' } }}
            transition={{ duration: DURATION.print, ease: EASE_PAPER }}
            className="print-sheet mx-auto max-w-sm border border-[#292827] bg-[#FAF6EC] px-5 py-6 text-center print:max-w-none print:border-0"
          >
            {heading.trim() && (
              <h3 className="font-editorial text-2xl leading-tight break-words text-[#292827] print:text-5xl">
                {heading.trim()}
              </h3>
            )}
            {project && (
              <p className="mt-1.5 font-mono text-xs break-words text-[#54514C] print:mt-4 print:text-base">
                {[formatShortDate(project.deadline), project.location ?? project.venue?.name]
                  .filter(Boolean)
                  .join(' • ')}
              </p>
            )}
            <img
              src={made.imageUrl}
              alt={`QR code for ${made.value}`}
              onError={() => {
                setMade(null);
                setError('The QR picture could not be shown. Try again.');
              }}
              className="mx-auto my-4 aspect-square w-60 max-w-full [image-rendering:pixelated] print:my-8 print:w-[100mm]"
            />
            <p className="text-sm font-semibold text-[#292827] print:text-2xl">
              {made.isLink ? (project ? 'Scan to register' : 'Scan to open') : 'Scan to read'}
            </p>
            {instructions.trim() && (
              <p className="mt-1 text-sm break-words text-[#54514C] print:mt-3 print:text-lg">
                {instructions.trim()}
              </p>
            )}
            {made.isLink && (
              <p className="mt-2 font-mono text-[11px] break-all text-[#54514C] print:mt-4 print:text-sm">
                {made.value}
              </p>
            )}
          </motion.div>

          <p role="status" className="flex items-start gap-2 text-xs text-[#54514C]">
            {made.checked ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2F6F4E]" aria-hidden="true" />
            ) : (
              <Info className="h-4 w-4 shrink-0 text-[#C48A1E]" aria-hidden="true" />
            )}
            <span>
              {made.checked
                ? 'Scan test passed: the picture reads back as exactly this text.'
                : 'The scan test was unavailable. Try this code with a phone before you print it.'}{' '}
              The code is fixed, so if the link changes you need a new one.
            </span>
          </p>
        </>
      )}

      <p className="text-xs text-[#54514C]">
        Codes are made by goQR.me, so the text above is sent to them. Avoid private details.
      </p>

      {made && isCurrent && (
        <DialogActions>
          <Button
            variant="outline"
            size="sm"
            loading={savingSvg}
            leftIcon={<Download className="h-3.5 w-3.5" />}
            onClick={() => void handleSvg()}
          >
            SVG
          </Button>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Download className="h-3.5 w-3.5" />}
            onClick={() => {
              downloadBlob(`${fileName}.png`, made.image);
              toast.success('Downloaded the PNG.');
            }}
          >
            PNG
          </Button>
          <Button size="sm" leftIcon={<Printer className="h-3.5 w-3.5" />} onClick={() => window.print()}>
            Print
          </Button>
        </DialogActions>
      )}
    </form>
  );
}
