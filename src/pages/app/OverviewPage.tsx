import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  ChefHat,
  FileText,
  FolderPlus,
  History,
  Plus,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Project, ProjectSummary } from '@/types';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/shared/Badge';
import { Button } from '@/components/shared/Button';
import { Card } from '@/components/shared/Card';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { CrewWorkloadBar } from '@/components/shared/CrewWorkloadBar';
import { EmptyState } from '@/components/shared/EmptyState';
import { ProgressBar } from '@/components/shared/ProgressBar';
import { ForYou } from '@/components/club/ForYou';
import { EventDesk } from '@/components/events/EventDesk';
import { EventDetailsModal, type EventTab } from '@/components/events/EventDetailsModal';
import { ProjectCard } from '@/components/projects/ProjectCard';
import { ProjectFormModal } from '@/components/projects/ProjectFormModal';
import { SpecialsModal } from '@/components/projects/SpecialsModal';
import { ZReportModal } from '@/components/reports/ZReportModal';
import { useKitchenStore } from '@/store/useKitchenStore';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { useRights } from '@/store/clubContext';
import {
  calculateChefWorkload,
  calculateOverviewMetrics,
  calculateProjectSummary,
} from '@/utils/calculations';
import {
  formatRelativeTimestamp,
  formatShortDate,
  getDeadlineBucket,
  getTodayIsoDate,
} from '@/utils/dateUtils';

export function OverviewPage() {
  const navigate = useNavigate();
  const path = useKitchenPath();
  const rights = useRights();
  const workspace = useKitchenStore((state) => state.workspace);
  const projects = useKitchenStore((state) => state.projects);
  const orders = useKitchenStore((state) => state.orders);
  const crew = useKitchenStore((state) => state.crew);
  const activity = useKitchenStore((state) => state.activity);
  const setSelectedProjectId = useKitchenStore((state) => state.setSelectedProjectId);
  const deleteProject = useKitchenStore((state) => state.deleteProject);

  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [deletingSummary, setDeletingSummary] = useState<ProjectSummary | null>(null);
  const nextEvent = useMemo(
    () =>
      projects
        .filter(
          (p) => (p.status === 'active' || p.status === 'planning') && p.deadline >= getTodayIsoDate(),
        )
        .sort((a, b) => a.deadline.localeCompare(b.deadline))[0],
    [projects],
  );
  // The landing page can link straight to one part of the next event
  const { state: linkState } = useLocation() as { state: { eventTab?: EventTab } | null };
  const [details, setDetails] = useState<{ projectId: string; tab: EventTab } | null>(
    linkState?.eventTab && nextEvent ? { projectId: nextEvent.id, tab: linkState.eventTab } : null,
  );
  const closeDetails = () => {
    setDetails(null);
    if (linkState?.eventTab) navigate(path('/app'), { replace: true, state: null });
  };
  const [specialsOpen, setSpecialsOpen] = useState(false);
  const [zReportProjectId, setZReportProjectId] = useState<string | null | undefined>(undefined);

  const metrics = useMemo(
    () => calculateOverviewMetrics(orders, projects),
    [orders, projects],
  );

  const projectSummaries = useMemo(
    () => projects.map((project) => calculateProjectSummary(project, orders)),
    [projects, orders],
  );

  const crewWorkloads = useMemo(
    () =>
      crew.map((member) => ({
        member,
        workload: calculateChefWorkload(member.id, orders),
      })),
    [crew, orders],
  );

  const upcomingDeadlines = useMemo(() => {
    const projectMap = new Map(projects.map((p) => [p.id, p]));
    return orders
      .filter((o) => o.status !== 'served' && o.dueDate !== null)
      .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
      .slice(0, 5)
      .map((order) => ({
        order,
        project: projectMap.get(order.projectId),
        bucket: getDeadlineBucket(order),
      }));
  }, [orders, projects]);

  const handleOpenProjectInKitchen = (projectId: string) => {
    setSelectedProjectId(projectId);
    navigate(path('/app/kitchen'));
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        eyebrow="Kitchen Pulse"
        title={workspace.name}
        description={workspace.description}
        actions={
          <>
            <Button
              variant="outline"
              size="md"
              leftIcon={<BookOpen className="h-4 w-4" />}
              onClick={() => setSpecialsOpen(true)}
            >
              Chef&apos;s Specials
            </Button>
            <Button
              variant="outline"
              size="md"
              leftIcon={<FileText className="h-4 w-4" />}
              onClick={() => setZReportProjectId(null)}
            >
              Z-Report
            </Button>
            {rights.organiser && (
            <Button
              variant="outline"
              size="md"
              leftIcon={<FolderPlus className="h-4 w-4" />}
              onClick={() => {
                setEditingProject(null);
                setProjectModalOpen(true);
              }}
            >
              New Project
            </Button>
            )}
            <Link to={path('/app/kitchen')}>
              <Button variant="primary" size="md" rightIcon={<ArrowRight className="h-4 w-4" />}>
                Open Kitchen
              </Button>
            </Link>
          </>
        }
      />

      <ForYou />

      {/* Main summary strip */}
      <section aria-label="Workspace summary" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Card variant="editorial" className="p-4 sm:p-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#66625C]">
            Total Orders
          </p>
          <p className="mt-2 font-editorial text-4xl text-[#292827] tabular-nums">
            {metrics.totalOrders}
          </p>
          <p className="mt-1 text-xs text-[#54514C]">
            {metrics.activeProjects} active project{metrics.activeProjects === 1 ? '' : 's'}
          </p>
        </Card>

        <Card variant="editorial" className="p-4 sm:p-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#66625C]">
            In The Kitchen
          </p>
          <p className="mt-2 font-editorial text-4xl text-[#292827] tabular-nums">
            {metrics.pendingOrders + metrics.inProgressOrders}
          </p>
          <p className="mt-1 text-xs text-[#54514C]">
            {metrics.pendingOrders} To Do • {metrics.inProgressOrders} In Progress
          </p>
        </Card>

        <Card variant="editorial" className="p-4 sm:p-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#66625C]">
            Completion
          </p>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2">
            <span className="font-editorial text-4xl text-[#292827] tabular-nums">
              {metrics.completionPercentage}%
            </span>
            <span className="font-mono text-xs text-[#22543A]">
              ({metrics.servedOrders} served)
            </span>
          </div>
          <ProgressBar
            value={metrics.completionPercentage}
            className="mt-2 h-2"
            barClassName="bg-[#2F6F4E]"
          />
        </Card>

        <Card variant="dark" className="p-4 sm:p-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#F5EEDC]/65">
            Attention Needed
          </p>
          <p className="mt-2 font-editorial text-4xl text-[#F5EEDC] tabular-nums">
            {metrics.overdueOrders}
          </p>
          <p className="mt-1 text-xs text-[#F5EEDC]/75">
            {metrics.overdueOrders === 0
              ? 'No overdue orders right now.'
              : `Overdue order${metrics.overdueOrders === 1 ? '' : 's'} past deadline`}
          </p>
        </Card>
      </section>

      {nextEvent && (
        <EventDesk
          project={nextEvent}
          onOpen={(tab) => setDetails({ projectId: nextEvent.id, tab })}
        />
      )}

      {/* Kitchen status distribution bar */}
      <Card variant="surface" className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <ChefHat className="h-4 w-4 text-[#C83E32]" aria-hidden="true" />
            <h2 className="font-editorial text-xl text-[#292827]">Kitchen Line Status</h2>
          </div>
          <Link
            to={path('/app/kitchen')}
            className="tap inline-flex items-center gap-1 text-xs font-semibold text-[#B03227] hover:underline"
          >
            <span>Go to Kitchen Board</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <div className="rounded-[6px] border border-[#292827]/15 bg-[#EAE0C8]/65 p-2.5 sm:p-3.5">
            <span className="font-mono text-[11px] uppercase sm:tracking-wider text-[#54514C]">
              To Do
            </span>
            <p className="mt-1 font-editorial text-2xl text-[#292827] tabular-nums">
              {metrics.pendingOrders}
            </p>
          </div>
          <div className="rounded-[6px] border border-[#C48A1E]/30 bg-[#F9EED6]/75 p-2.5 sm:p-3.5">
            <span className="font-mono text-[11px] uppercase sm:tracking-wider text-[#875C0C]">
              In Progress
            </span>
            <p className="mt-1 font-editorial text-2xl text-[#292827] tabular-nums">
              {metrics.inProgressOrders}
            </p>
          </div>
          <div className="rounded-[6px] border border-[#2F6F4E]/30 bg-[#DFEDE4]/75 p-2.5 sm:p-3.5">
            <span className="font-mono text-[11px] uppercase sm:tracking-wider text-[#22543A]">
              Served
            </span>
            <p className="mt-1 font-editorial text-2xl text-[#292827] tabular-nums">
              {metrics.servedOrders}
            </p>
          </div>
        </div>
      </Card>

      {/* Projects Overview */}
      <section aria-labelledby="projects-heading">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 id="projects-heading" className="font-editorial text-2xl text-[#292827]">
            Projects ({projects.length})
          </h2>
          {rights.organiser && (
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => {
              setEditingProject(null);
              setProjectModalOpen(true);
            }}
          >
            Add Project
          </Button>
          )}
        </div>

        {projectSummaries.length === 0 ? (
          <EmptyState
            icon={<FolderPlus className="h-5 w-5" />}
            title="No projects yet"
            description={
              rights.organiser
                ? "Create a project for your club's next event, workshop, or recruitment drive."
                : 'An organiser creates the first project. It will appear here.'
            }
            action={
              rights.organiser && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setEditingProject(null);
                  setProjectModalOpen(true);
                }}
              >
                Create First Project
              </Button>
              )
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {projectSummaries.map((summary) => (
              <ProjectCard
                key={summary.project.id}
                summary={summary}
                onOpenInKitchen={handleOpenProjectInKitchen}
                onOpenDetails={(projectId, tab) => setDetails({ projectId, tab })}
                onEdit={(s) => {
                  setEditingProject(s.project);
                  setProjectModalOpen(true);
                }}
                onDelete={(s) => setDeletingSummary(s)}
                onOpenZReport={(projId) => setZReportProjectId(projId)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Bottom split: Crew Workload + Upcoming Deadlines + Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Crew Workload */}
        <section aria-labelledby="crew-overview-heading" className="min-w-0 lg:col-span-5">
          <div className="flex items-center justify-between mb-3">
            <h2 id="crew-overview-heading" className="font-editorial text-2xl text-[#292827]">
              Crew Workload
            </h2>
            <Link
              to={path('/app/crew')}
              className="tap inline-flex items-center justify-end text-xs font-semibold text-[#B03227] hover:underline"
            >
              Manage Crew
            </Link>
          </div>

          <Card variant="editorial" className="p-4 space-y-4">
            {crewWorkloads.length === 0 ? (
              <p className="text-xs text-[#66625C] py-4 text-center">
                No crew members added yet.
              </p>
            ) : (
              crewWorkloads.map(({ member, workload }) => (
                <div
                  key={member.id}
                  className="pb-3 border-b border-dashed border-[#292827]/15 last:border-b-0 last:pb-0"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div>
                      <p className="text-sm font-semibold text-[#292827]">{member.name}</p>
                      <p className="text-[11px] text-[#66625C]">{member.role}</p>
                    </div>
                    <div className="text-right font-mono text-[11px] tabular-nums">
                      <span className="text-[#22543A]">{workload.servedCount} served</span>
                      {workload.overdueCount > 0 && (
                        <span className="ml-2 text-[#C83E32] font-semibold">
                          {workload.overdueCount} overdue
                        </span>
                      )}
                    </div>
                  </div>
                  <CrewWorkloadBar
                    activeCount={workload.activeCount}
                    status={workload.status}
                    compact
                  />
                </div>
              ))
            )}
          </Card>
        </section>

        {/* Upcoming Deadlines + Recent Activity */}
        <div className="min-w-0 lg:col-span-7 space-y-6">
          <section aria-labelledby="deadlines-heading">
            <div className="flex items-center gap-2 mb-3">
              <CalendarClock className="h-4 w-4 text-[#C83E32]" aria-hidden="true" />
              <h2 id="deadlines-heading" className="font-editorial text-2xl text-[#292827]">
                Upcoming Deadlines
              </h2>
            </div>

            <Card variant="editorial" className="p-4">
              {upcomingDeadlines.length === 0 ? (
                <p className="text-xs text-[#66625C] py-4 text-center">
                  All scheduled orders are served or have no deadline set.
                </p>
              ) : (
                <ul className="divide-y divide-dashed divide-[#292827]/15">
                  {upcomingDeadlines.map(({ order, project, bucket }) => (
                    <li key={order.id} className="py-2.5 first:pt-0 last:pb-0">
                      <button
                        type="button"
                        onClick={() => handleOpenProjectInKitchen(order.projectId)}
                        className="text-left flex items-center justify-between gap-3 hover:bg-[#EAE0C8]/50 rounded-[4px] px-2 py-1 max-lg:min-h-11 -mx-2 w-[calc(100%+1rem)] transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="shrink-0 font-mono text-[11px] font-semibold text-[#54514C]">
                              {order.ticketNumber}
                            </span>
                            <span className="min-w-0 text-sm font-medium text-[#292827] truncate">
                              {order.title}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#66625C] truncate">
                            {project?.name ?? 'Unknown Project'}
                          </p>
                        </div>

                        <Badge
                          variant={
                            bucket === 'overdue'
                              ? 'tomato'
                              : bucket === 'today'
                                ? 'mustard'
                                : 'neutral'
                          }
                          mono
                          className="shrink-0"
                        >
                          {bucket === 'overdue'
                            ? `Overdue (${formatShortDate(order.dueDate)})`
                            : bucket === 'today'
                              ? 'Due Today'
                              : formatShortDate(order.dueDate)}
                        </Badge>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </section>

          <section aria-labelledby="activity-heading">
            <div className="flex items-center gap-2 mb-3">
              <History className="h-4 w-4 text-[#54514C]" aria-hidden="true" />
              <h2 id="activity-heading" className="font-editorial text-2xl text-[#292827]">
                Recent Activity
              </h2>
            </div>

            <Card variant="editorial" className="p-4">
              {activity.length === 0 ? (
                <p className="text-xs text-[#66625C] py-4 text-center">
                  No activity recorded yet. Create, move, or assign an order to see live history.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {activity.slice(0, 6).map((entry) => (
                    <li
                      key={entry.id}
                      className="flex items-start justify-between gap-3 text-xs border-b border-dashed border-[#292827]/12 pb-2 last:border-b-0 last:pb-0"
                    >
                      <span className="min-w-0 break-words text-[#292827]">
                        {entry.description}
                        {entry.actorName && (
                          <span className="text-[#66625C]"> By {entry.actorName}.</span>
                        )}
                      </span>
                      <span className="font-mono text-[11px] text-[#66625C] shrink-0">
                        {formatRelativeTimestamp(entry.timestamp)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </section>
        </div>
      </div>

      <ProjectFormModal
        open={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        project={editingProject}
        onSetUpEvent={(projectId) => setDetails({ projectId, tab: 'venue' })}
      />

      <EventDetailsModal
        projectId={details?.projectId ?? null}
        initialTab={details?.tab}
        onClose={closeDetails}
      />

      <SpecialsModal open={specialsOpen} onClose={() => setSpecialsOpen(false)} />

      <ZReportModal
        open={zReportProjectId !== undefined}
        onClose={() => setZReportProjectId(undefined)}
        project={
          zReportProjectId
            ? projects.find((p) => p.id === zReportProjectId) ?? null
            : null
        }
      />

      <ConfirmationDialog
        open={Boolean(deletingSummary)}
        onClose={() => setDeletingSummary(null)}
        onConfirm={() => {
          if (!deletingSummary) return;
          deleteProject(deletingSummary.project.id);
          toast.success(`Deleted project "${deletingSummary.project.name}".`);
        }}
        title="Delete Project?"
        description={
          deletingSummary
            ? `Deleting "${deletingSummary.project.name}" will also permanently remove its ${deletingSummary.totalOrders} associated order(s). This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Project"
      />
    </div>
  );
}
