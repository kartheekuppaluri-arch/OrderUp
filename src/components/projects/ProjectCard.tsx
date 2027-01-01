import {
  ArrowRight,
  Calendar,
  CalendarDays,
  CalendarX2,
  FileText,
  MapPin,
  Pencil,
  QrCode,
  Trash2,
} from 'lucide-react';
import type { EventTab } from '@/components/events/EventDetailsModal';
import type { ProjectSummary, ProjectStatus } from '@/types';
import { Badge, type BadgeVariant } from '@/components/shared/Badge';
import { Card } from '@/components/shared/Card';
import { ProgressBar } from '@/components/shared/ProgressBar';
import { useRights } from '@/store/clubContext';
import { useSchedule } from '@/hooks/useSchedule';
import { formatShortDate } from '@/utils/dateUtils';
import { getDateFlags } from '@/utils/schedule';

interface ProjectCardProps {
  summary: ProjectSummary;
  onOpenInKitchen: (projectId: string) => void;
  onOpenDetails: (projectId: string, tab: EventTab) => void;
  onEdit: (summary: ProjectSummary) => void;
  onDelete: (summary: ProjectSummary) => void;
  onOpenZReport?: (projectId: string) => void;
}

const STATUS_BADGE: Record<ProjectStatus, { label: string; variant: BadgeVariant }> = {
  active: { label: 'Active', variant: 'tomato' },
  planning: { label: 'Planning', variant: 'mustard' },
  completed: { label: 'Completed', variant: 'herb' },
  archived: { label: 'Archived', variant: 'neutral' },
};

export function ProjectCard({
  summary,
  onOpenInKitchen,
  onOpenDetails,
  onEdit,
  onDelete,
  onOpenZReport,
}: ProjectCardProps) {
  const { project, totalOrders, servedOrders, overdueOrders, completionPercentage } = summary;
  const rights = useRights();
  const badge = STATUS_BADGE[project.status];
  const dateFlag = getDateFlags(project.deadline, useSchedule()).find((flag) => flag.strong);

  const stations: Array<{ tab: EventTab; label: string; icon: typeof MapPin; action: string }> = [
    {
      tab: 'schedule',
      label: 'Date',
      icon: CalendarDays,
      action: dateFlag ? 'Check it' : 'Holidays',
    },
    { tab: 'venue', label: 'Venue', icon: MapPin, action: project.venue ? 'On the map' : 'Find it' },
    {
      tab: 'registration',
      label: 'Sign-up',
      icon: QrCode,
      action: project.registration ? 'QR code' : 'Add link',
    },
  ];

  return (
    <Card
      variant="editorial"
      className="p-4 sm:p-5 flex flex-col justify-between transition-[box-shadow,translate] duration-150 lg:hover:-translate-y-0.5 lg:hover:shadow-[3px_3px_0px_#292827]"
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <Badge variant="outline" mono>
            {project.category}
          </Badge>
          <div className="flex items-center gap-1.5">
            <Badge variant={badge.variant} mono>
              {badge.label}
            </Badge>
            {rights.runs(project.id) && (
            <button
              type="button"
              onClick={() => onEdit(summary)}
              aria-label={`Edit project ${project.name}`}
              className="tap press max-lg:-my-2 inline-flex h-7 w-7 items-center justify-center rounded-[4px] text-[#54514C] hover:bg-[#EAE0C8] hover:text-[#292827] cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            )}
            {rights.organiser && (
            <button
              type="button"
              onClick={() => onDelete(summary)}
              aria-label={`Delete project ${project.name}`}
              className="tap press max-lg:-my-2 inline-flex h-7 w-7 items-center justify-center rounded-[4px] text-[#54514C] hover:bg-[#F7E1DE] hover:text-[#C83E32] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            )}
          </div>
        </div>

        <h3 className="mt-3 font-editorial text-xl text-[#292827] leading-snug">
          {project.name}
        </h3>
        <p className="mt-1.5 text-xs text-[#54514C] line-clamp-2 leading-relaxed">
          {project.description}
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-3 font-mono text-[11px] text-[#54514C]">
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3 w-3 text-[#C83E32]" aria-hidden="true" />
            Due {formatShortDate(project.deadline)}
          </span>
          {dateFlag && (
            <span className="inline-flex min-w-0 max-w-full items-center gap-1 font-semibold text-[#875C0C]">
              <CalendarX2 className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate">On {dateFlag.label}</span>
            </span>
          )}
          {project.location && (
            <span className="inline-flex min-w-0 max-w-full items-center gap-1">
              <MapPin className="h-3 w-3 shrink-0 text-[#66625C]" aria-hidden="true" />
              <span className="truncate">{project.location}</span>
            </span>
          )}
        </div>

        <div
          role="group"
          aria-label={`Event details for ${project.name}`}
          className="mt-3.5 grid grid-cols-3 divide-x divide-[#292827]/20 overflow-hidden rounded-[4px] border border-[#292827]/30 bg-[#F5EEDC]"
        >
          {stations.map(({ tab, label, icon: Icon, action }) => (
            <button
              key={tab}
              type="button"
              onClick={() => onOpenDetails(project.id, tab)}
              aria-label={`${label} for ${project.name}: ${action}`}
              className="flex min-h-14 min-w-0 cursor-pointer flex-col items-start justify-center px-2 py-1.5 text-left transition-colors hover:bg-[#EAE0C8] active:bg-[#DDD0B4]"
            >
              <span className="flex items-center gap-1 text-xs font-semibold whitespace-nowrap text-[#292827]">
                <Icon className="h-3.5 w-3.5 shrink-0 text-[#C83E32]" aria-hidden="true" />
                {label}
              </span>
              <span className="mt-0.5 text-[11px] leading-tight text-[#54514C]">{action}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 pt-3.5 border-t border-dashed border-[#292827]/20">
        <div className="flex items-center justify-between font-mono text-[11px] tabular-nums mb-1.5">
          <span className="text-[#54514C]">
            {servedOrders}/{totalOrders} orders served
          </span>
          <span className="font-semibold text-[#292827]">{completionPercentage}%</span>
        </div>
        <ProgressBar value={completionPercentage} className="h-2" />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2">
          {overdueOrders > 0 ? (
            <span className="font-mono text-[11px] font-semibold text-[#C83E32]">
              {overdueOrders} overdue
            </span>
          ) : (
            <span className="font-mono text-[11px] text-[#2F6F4E]">On track</span>
          )}

          <div className="flex items-center gap-3">
            {onOpenZReport && (
              <button
                type="button"
                onClick={() => onOpenZReport(project.id)}
                className="tap inline-flex items-center gap-1 text-xs font-medium text-[#54514C] hover:text-[#292827] transition-colors cursor-pointer"
              >
                <FileText className="h-3 w-3" aria-hidden="true" />
                <span>Z-Report</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenInKitchen(project.id)}
              className="tap inline-flex items-center gap-1 text-xs font-semibold text-[#292827] hover:text-[#B03227] transition-colors cursor-pointer"
            >
              <span>Open in Kitchen</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </Card>
  );
}
