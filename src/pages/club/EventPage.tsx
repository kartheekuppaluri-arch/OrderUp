import { useState } from 'react';
import { ArrowLeft, ChefHat, FileText, Pencil, Trash2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { PrepSheet } from '@/components/club/event/PrepSheet';
import { TasteTest, useTasteTest } from '@/components/club/event/TasteTest';
import { Closing } from '@/components/club/close/parts';
import { SignUpSection } from '@/components/club/guests/SignUpSection';
import { Borrowed, Places, RunOfShow, useService } from '@/components/club/service/sections';
import { useTill } from '@/components/club/till/useTill';
import { EventDesk } from '@/components/events/EventDesk';
import { EventDetailsModal, type EventTab } from '@/components/events/EventDetailsModal';
import { PageHeader } from '@/components/layout/PageHeader';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { ProjectFormModal } from '@/components/projects/ProjectFormModal';
import { ZReportModal } from '@/components/reports/ZReportModal';
import { Button } from '@/components/shared/Button';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { EmptyState } from '@/components/shared/EmptyState';
import { useClub, useRights } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';
import type { Project } from '@/types';
import { budgets, formatPaise } from '@/utils/till';

export function EventPage() {
  const { event } = useParams();
  const path = useKitchenPath();
  const project = useKitchenStore((state) => state.projects.find((one) => one.id === event));
  const back = (
    <Link to={path('/app/events')} className="tap mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#54514C] hover:text-[#292827]">
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
      All events
    </Link>
  );
  return (
    <div>
      {back}
      {project ? (
        <Event key={project.id} project={project} />
      ) : (
        <EmptyState title="This event is not here" description="It may have been deleted, or the address is wrong." />
      )}
    </div>
  );
}

function Event({ project }: { project: Project }) {
  const club = useClub()!;
  const rights = useRights();
  const navigate = useNavigate();
  const path = useKitchenPath();
  const count = useKitchenStore((state) => state.orders.filter((order) => order.projectId === project.id).length);
  const choose = useKitchenStore((state) => state.setSelectedProjectId);
  const deleteProject = useKitchenStore((state) => state.deleteProject);
  const service = useService();
  const tastes = useTasteTest(project, service.data?.bookings);
  const [tab, setTab] = useState<EventTab | null>(null);
  const [open, setOpen] = useState<'edit' | 'report' | 'delete' | null>(null);
  const close = () => setOpen(null);
  const leads = club.people.filter((person) => person.leads.includes(project.id)).map((person) => person.name);
  const runs = rights.runs(project.id);

  return (
    <>
      <PageHeader
        eyebrow={project.category}
        title={project.name}
        description={project.description}
        actions={
          <>
            {runs && (
              <Button variant="outline" leftIcon={<Pencil className="h-4 w-4" />} onClick={() => setOpen('edit')}>
                Edit
              </Button>
            )}
            <Button variant="outline" leftIcon={<FileText className="h-4 w-4" />} onClick={() => setOpen('report')}>
              Z-Report
            </Button>
            <Button
              leftIcon={<ChefHat className="h-4 w-4" />}
              onClick={() => {
                choose(project.id);
                navigate(path('/app/kitchen'));
              }}
            >
              Open in Kitchen
            </Button>
          </>
        }
      />
      <p className="-mt-2 mb-6 text-sm text-[#54514C] sm:-mt-4">
        {leads.length > 0 ? `Led by ${leads.join(', ')}.` : 'Nobody leads this event yet, so organisers decide.'}
      </p>

      <Closing project={project} runs={runs} />

      <div className="space-y-10">
        <EventDesk title="When, where and sign-ups" project={project} onOpen={setTab} />
        <section aria-labelledby="prep-heading">
          <h2 id="prep-heading" className="mb-3 font-editorial text-2xl">
            Prep sheet
          </h2>
          <PrepSheet project={project} />
        </section>
        <RunOfShow desk={service} project={project} />
        <Places desk={service} project={project} />
        <Borrowed desk={service} project={project} />
        <section aria-labelledby="ready-heading">
          <h2 id="ready-heading" className="mb-1 font-editorial text-2xl">
            Is it ready?
          </h2>
          <TasteTest project={project} tastes={tastes} onOpen={setTab} />
        </section>
        <SignUpSection project={project} />
        <Money project={project} />
        {rights.organiser && (
          <Button variant="ghost" size="sm" leftIcon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => setOpen('delete')}>
            Delete this event
          </Button>
        )}
      </div>

      <EventDetailsModal projectId={tab ? project.id : null} initialTab={tab ?? undefined} onClose={() => setTab(null)} />
      <ProjectFormModal open={open === 'edit'} onClose={close} project={project} />
      <ZReportModal open={open === 'report'} onClose={close} project={project} />
      <ConfirmationDialog
        open={open === 'delete'}
        onClose={close}
        onConfirm={() => {
          navigate(path('/app/events'));
          deleteProject(project.id);
          toast.success(`Deleted "${project.name}".`);
        }}
        title="Delete this event?"
        description={`"${project.name}" and its ${count} order(s) will be gone for everyone in the club. This cannot be undone.`}
        confirmLabel="Delete event"
      />
    </>
  );
}

/** Amounts are for people with the Till key. Everyone else can only send something in. */
function Money({ project }: { project: Project }) {
  const path = useKitchenPath();
  const holder = useClub()!.me.keys.includes('till');
  const { till } = useTill(holder);
  const group = till?.holder ? budgets(till).find((one) => one.project === project.id) : undefined;
  const link = 'tap font-semibold text-[#B03227] underline';
  return (
    <section aria-labelledby="money-heading">
      <h2 id="money-heading" className="mb-1 font-editorial text-2xl">
        Money
      </h2>
      {holder && till && (
        <p className="text-sm">
          {group
            ? `${formatPaise(group.spent)} spent of ${formatPaise(group.planned)} planned.${group.waiting > 0 ? ` ${formatPaise(group.waiting)} waits for approval.` : ''}`
            : 'No budget and no expenses yet.'}{' '}
          <Link to={path('/app/till?view=budget')} className={link}>Budget</Link>
        </p>
      )}
      <p className="mt-1 text-sm text-[#54514C]">
        Paid for something yourself?{' '}
        <Link to={path(`/app/till?new=${project.id}`)} className={link}>
          Add an expense
        </Link>
      </p>
    </section>
  );
}
