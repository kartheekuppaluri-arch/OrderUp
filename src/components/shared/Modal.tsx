import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useIsPresent } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '@/utils/cn';
import { DURATION, EASE_EXIT, EASE_PAPER, useCalmMotion } from '@/utils/motion';
import { useMediaQuery } from '@/hooks/useMediaQuery';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  maxWidthClass?: string;
}

/** Open dialogs, oldest first: only the last one reacts to Escape and Tab. */
const openDialogs: symbol[] = [];

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="file"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/**
 * A centred dialog on larger screens and a bottom sheet on phones. Rendered at the end of the
 * page so no animated or sticky ancestor can trap or clip it.
 */
export function Modal({ open, ...panel }: ModalProps) {
  return createPortal(
    <AnimatePresence>{open && <DialogPanel key="dialog" {...panel} />}</AnimatePresence>,
    document.body,
  );
}

function DialogPanel({
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = 'max-w-xl',
}: Omit<ModalProps, 'open'>) {
  const titleId = useId();
  const calm = useCalmMotion();
  const isPhone = useMediaQuery('(max-width: 639px)');
  const isPresent = useIsPresent();
  const overlayRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Focus moves in on open, stays inside while open, and goes back where it was on close
  useEffect(() => {
    if (!isPresent) return;
    const panel = panelRef.current;
    if (!panel) return;

    const id = Symbol('dialog');
    openDialogs.push(id);
    const opener = document.activeElement as HTMLElement | null;
    const isTouch = window.matchMedia('(pointer: coarse)').matches;
    // On touch screens focusing a field would throw the keyboard over the form
    const firstField = isTouch
      ? null
      : panel.querySelector<HTMLElement>(
          'input:not([type="checkbox"]):not([type="file"]), textarea, select',
        );
    (firstField ?? panel).focus({ preventScroll: true });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (openDialogs[openDialogs.length - 1] !== id) return;
      if (event.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (el) => el.getClientRects().length > 0,
      );
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!panel.contains(active) || (event.shiftKey && (active === first || active === panel))) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      openDialogs.splice(openDialogs.indexOf(id), 1);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [isPresent]);

  // Keep the sheet inside what is left of the screen when the on-screen keyboard opens
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    let lastHeight = viewport.height;
    const fit = () => {
      const overlay = overlayRef.current;
      if (!overlay || viewport.scale > 1.01) return;
      const keyboardOpen = window.innerHeight - viewport.height > 80;
      overlay.style.height = keyboardOpen ? `${viewport.height}px` : '';
      overlay.style.top = keyboardOpen ? `${viewport.offsetTop}px` : '';
      // Some browsers shrink the page itself, others only the visible part: handle both
      if (viewport.height < lastHeight - 80 && overlay.contains(document.activeElement)) {
        document.activeElement?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      }
      lastHeight = viewport.height;
    };
    viewport.addEventListener('resize', fit);
    viewport.addEventListener('scroll', fit);
    return () => {
      viewport.removeEventListener('resize', fit);
      viewport.removeEventListener('scroll', fit);
    };
  }, []);

  const hidden = calm
    ? { opacity: 0 }
    : isPhone
      ? { opacity: 1, y: '100%' }
      : { opacity: 0, y: 14, scale: 0.985 };

  return (
    <motion.div
      ref={overlayRef}
      data-dialog-overlay
      inert={!isPresent}
      className="fixed inset-x-0 top-0 h-dvh z-[60] flex items-end justify-center bg-[#292827]/55 sm:items-center sm:p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: DURATION.quick, ease: EASE_EXIT } }}
      transition={{ duration: DURATION.quick }}
      onClick={onClose}
    >
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        initial={hidden}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ ...hidden, transition: { duration: DURATION.quick, ease: EASE_EXIT } }}
        transition={{ duration: isPhone ? 0.4 : DURATION.base, ease: EASE_PAPER }}
        className={cn(
          'flex w-full flex-col border-[#292827] bg-[#FAF6EC] text-[#292827] outline-none',
          'max-h-[94%] rounded-t-[12px] border-t-2',
          'sm:max-h-[90%] sm:rounded-[6px] sm:border-2 sm:shadow-[6px_6px_0px_#292827]',
          maxWidthClass,
          'max-sm:max-w-none',
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-dashed border-[#292827]/25 px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0 pt-1 sm:pt-0">
            <h2
              id={titleId}
              className="font-editorial text-xl leading-tight break-words sm:text-2xl"
            >
              {title}
            </h2>
            {subtitle && <p className="mt-1 text-xs text-[#54514C]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="press inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[5px] border border-[#292827]/25 bg-[#F5EEDC] hover:bg-[#EAE0C8] lg:h-9 lg:w-9"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div
          data-dialog-body
          className="scroll-pt-8 scroll-pb-24 overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-5 sm:pb-5"
        >
          {children}
        </div>
      </motion.div>
    </motion.div>
  );
}

/** The dialog's buttons: always in reach at the bottom, however long the content above is. */
export function DialogActions({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        // Negative offsets cancel the scroll area's own padding, so nothing shows underneath
        'no-print sticky bottom-[calc(-1*max(1rem,env(safe-area-inset-bottom)))] z-10 -mx-4 -mb-[max(1rem,env(safe-area-inset-bottom))] flex flex-wrap items-center justify-end gap-2.5 border-t border-dashed border-[#292827]/25 bg-[#FAF6EC] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]',
        'sm:bottom-[-1.25rem] sm:-mx-6 sm:-mb-5 sm:px-6 sm:pb-4',
        'max-sm:[&>button]:flex-1',
        className,
      )}
    >
      {children}
    </div>
  );
}
