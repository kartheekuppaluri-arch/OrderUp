import { useState } from 'react';
import { BookOpen, FolderPlus } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AgendaView, MonthView } from '@/components/club/event/Calendar';
import { PageHeader } from '@/components/layout/PageHeader';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { ProjectFormModal } from '@/components/projects/ProjectFormModal';
import { SpecialsModal } from '@/components/projects/SpecialsModal';
import { Button } from '@/components/shared/Button';
import { EmptyState } from '@/components/shared/EmptyState';
import { useRights } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';
import type { Project } from '@/types';
import { cn } from '@/utils/cn';
import { formatShortDate, getTodayIsoDate } from '@/utils/dateUtils';
import { isBurnt } from '@/utils/eventWork';
import { daysBetween } from '@/utils/schedule';

const VIEWS = [
  { id: 'list', label: 'List' },
  { id: 'month', label: 'Month' },
  { id: 'agenda', label: 'Agenda' },
] as const;

export function EventsPage() {
  const rights = useRights();
  const navigate = useNavigate();
  const path = useKitchenPath();
  const projects = useKitchenStore((state) => state.projects);
  const [params, setParams] = useSearchParams();
  const view = VIEWS.find((one) => one.id === params.get('view'))?.id ?? 'list';
  const [onlyMine, setOnlyMine] = useState(false);
  const [creating, setCreating] = useState(false);
  const [specials, setSpecials] = useState(false);

  const today = getTodayIsoDate();
  const isOver = (project: Project) =>
    project.status === 'completed' || project.status === 'archived' || project.deadline < today;
  const ahead = projects.filter((one) => !isOver(one)).sort((a, b) => a.deadline.localeCompare(b.deadline));
  const over = projects.filter(isOver).sort((a, b) => b.deadline.localeCompare(a.deadline));

  return (
    <div>
      <PageHeader
        eyebrow="Events"
        title="What is coming up"
        actions={
          <>
            <Button variant="outline" leftIcon={<BookOpen className="h-4 w-4" />} onClick={() => setSpecials(true)}>
              Chef&apos;s Specials
            </Button>
            <Link to={path('/app/borrowed')}>
              <Button variant="outline">Borrowed</Button>
            </Link>
            {rights.organiser && (
              <Button leftIcon={<FolderPlus className="h-4 w-4" />} onClick={() => setCreating(true)}>
                New Project
              </Button>
            )}
          </>
        }
      />

      {projects.length === 0 ? (
        <EmptyState
          icon={<FolderPlus className="h-5 w-5" />}
          title="No events yet"
          description={
            rights.organiser
              ? "Start from one of the Chef's Specials and its orders come with it, or begin with an empty event."
              : 'An organiser creates the first event. It will appear here.'
          }
          action={rights.organiser && <Button size="sm" onClick={() => setSpecials(true)}>Start from a Special</Button>}
        />
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="View" className="inline-flex rounded-[6px] border border-[#292827]/40 p-0.5">
              {VIEWS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={view === id}
                  onClick={() => setParams(id === 'list' ? {} : { view: id }, { replace: true })}
                  className={cn(
                    'min-h-9 cursor-pointer rounded-[4px] px-4 text-sm font-medium max-lg:min-h-11',
                    view === id ? 'bg-[#292827] text-[#F5EEDC]' : 'hover:bg-[#EAE0C8]',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            {view !== 'list' && (
              <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-sm max-lg:min-h-11">
                <input
                  type="checkbox"
                  checked={onlyMine}
                  onChange={(event) => setOnlyMine(event.target.checked)}
                  className="h-4 w-4 accent-[#C83E32]"
                />
                Only my orders
              </label>
            )}
          </div>

          {view === 'month' && <MonthView mine={onlyMine ? rights.me : null} />}
          {view === 'agenda' && <AgendaView mine={onlyMine ? rights.me : null} />}
          {view === 'list' && (
            <div className="space-y-8">
              {ahead.length > 0 ? (
                <EventRows projects={ahead} today={today} />
              ) : (
                <p className="text-sm text-[#54514C]">Nothing is planned after today.</p>
              )}
              {over.length > 0 && (
                <section>
                  <h2 className="mb-2 font-editorial text-xl">Over</h2>
                  <EventRows projects={over} today={today} over />
                </section>
              )}
            </div>
          )}
          <p className="mt-8 text-sm text-[#54514C]">
            <Link to={path('/app/intelligence')} className="tap font-semibold text-[#B03227] underline">
              Kitchen Intelligence
            </Link>{' '}
            has the charts across all events.
          </p>
        </>
      )}

      <ProjectFormModal
        open={creating}
        onClose={() => setCreating(false)}
        onSetUpEvent={(id) => navigate(path(`/app/events/${id}`))}
      />
      <SpecialsModal open={specials} onClose={() => setSpecials(false)} />
    </div>
  );
}

function EventRows({ projects, today, over }: { projects: Project[]; today: string; over?: boolean }) {
  const path = useKitchenPath();
  const orders = useKitchenStore((state) => state.orders);
  return (
    <ul className="border-t border-[#292827]">
      {projects.map((project) => {
        const own = orders.filter((order) => order.projectId === project.id);
        const served = own.filter((order) => order.status === 'served').length;
        const burnt = own.filter((order) => isBurnt(order, today)).length;
        const away = daysBetween(today, project.deadline);
        return (
          <li key={project.id} className="border-b border-[#292827]/40">
            <Link
              to={path(`/app/events/${project.id}`)}
              className="grid gap-x-6 gap-y-1 px-1 py-4 hover:bg-[#EAE0C8]/60 sm:grid-cols-[7rem_1fr_auto] sm:items-baseline"
            >
              <span className="font-mono text-xs text-[#54514C]">
                {formatShortDate(project.deadline)}
                {!over && (
                  <span className="sm:block"> {away === 0 ? 'today' : `in ${away} day${away === 1 ? '' : 's'}`}</span>
                )}
              </span>
              <span className="min-w-0">
                <span className="block font-editorial text-xl leading-snug break-words">{project.name}</span>
                <span className="block text-xs text-[#54514C]">
                  {[project.category, project.venue?.name ?? project.location].filter(Boolean).join(' · ')}
                </span>
              </span>
              <span className="text-sm">
                {own.length === 0 ? 'No orders yet' : `${served} of ${own.length} served`}
                {burnt > 0 && !over && <span className="font-semibold text-[#B03227]">, {burnt} burnt</span>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
