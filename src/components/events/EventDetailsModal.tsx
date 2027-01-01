import { useRef, useState, type KeyboardEvent } from 'react';
import { Modal } from '@/components/shared/Modal';
import { useRetained } from '@/hooks/useRetained';
import { useKitchenStore } from '@/store/useKitchenStore';
import { useRights } from '@/store/clubContext';
import { cn } from '@/utils/cn';
import { CalendarExport } from './CalendarExport';
import { QrCodeModal } from './QrCodeModal';
import { RegistrationTab } from './RegistrationTab';
import { ScheduleTab } from './ScheduleTab';
import { VenueTab } from './VenueTab';

export type EventTab = 'schedule' | 'calendar' | 'venue' | 'registration';

const TABS: Array<{ id: EventTab; label: string }> = [
  { id: 'schedule', label: 'Schedule' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'venue', label: 'Venue' },
  { id: 'registration', label: 'Registration' },
];

interface EventDetailsModalProps {
  /** The project to show, or null while closed. */
  projectId: string | null;
  initialTab?: EventTab;
  onClose: () => void;
}

/** When, where and how to sign up: everything about the event itself, next to its orders. */
export function EventDetailsModal({ projectId, initialTab = 'schedule', onClose }: EventDetailsModalProps) {
  const current = useKitchenStore((state) => state.projects.find((p) => p.id === projectId) ?? null);
  const project = useRetained(current);
  const rights = useRights();
  const [tab, setTab] = useState<EventTab>(initialTab);
  const [openedFor, setOpenedFor] = useState(projectId);
  const [qrOpen, setQrOpen] = useState(false);
  const tabRefs = useRef(new Map<EventTab, HTMLButtonElement>());

  // Each opening starts on the tab that was asked for
  if (projectId !== openedFor) {
    setOpenedFor(projectId);
    if (projectId) setTab(initialTab);
    setQrOpen(false);
  }
  if (!project) return null;

  const handleKeyDown = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const index = TABS.findIndex((item) => item.id === tab);
    const next = TABS[(index + step + TABS.length) % TABS.length].id;
    setTab(next);
    tabRefs.current.get(next)?.focus();
  };

  return (
    <>
      <Modal open={Boolean(current)} onClose={onClose} title={project.name} subtitle="Event details">
        <div
          role="tablist"
          aria-label="Event details"
          onKeyDown={handleKeyDown}
          className="mb-5 flex border-b border-[#292827]"
        >
          {TABS.map((item) => (
            <button
              key={item.id}
              ref={(node) => {
                if (node) tabRefs.current.set(item.id, node);
              }}
              type="button"
              role="tab"
              id={`event-tab-${item.id}`}
              aria-selected={tab === item.id}
              aria-controls="event-panel"
              tabIndex={tab === item.id ? 0 : -1}
              onClick={() => setTab(item.id)}
              className={cn(
                'min-h-11 grow cursor-pointer rounded-t-[4px] px-1.5 text-[13px] font-semibold transition-colors sm:basis-0 sm:text-sm',
                tab === item.id
                  ? 'bg-[#292827] text-[#F5EEDC]'
                  : 'text-[#54514C] hover:bg-[#EAE0C8] hover:text-[#292827]',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div id="event-panel" role="tabpanel" aria-labelledby={`event-tab-${tab}`}>
          {tab === 'schedule' && <ScheduleTab project={project} onLeave={onClose} />}
          {tab === 'calendar' && (
            <CalendarExport key={project.id} project={project} onLeave={onClose} />
          )}
          {tab === 'venue' && (
            <VenueTab key={project.id} project={project} canEdit={rights.runs(project.id)} />
          )}
          {tab === 'registration' && (
            <RegistrationTab
              key={project.id}
              project={project}
              canEdit={rights.runs(project.id)}
              onGenerate={() => setQrOpen(true)}
            />
          )}
        </div>
      </Modal>
      <QrCodeModal open={qrOpen && Boolean(current)} onClose={() => setQrOpen(false)} project={project} />
    </>
  );
}
