import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Eye, MoreHorizontal, Pencil, Trash2, UserCheck, UserX } from 'lucide-react';
import type { ChefWorkload, CrewMember } from '@/types';
import { Avatar } from '@/components/shared/Avatar';
import { Badge } from '@/components/shared/Badge';
import { Card } from '@/components/shared/Card';
import { CrewWorkloadBar } from '@/components/shared/CrewWorkloadBar';
import { getInitials } from '@/utils/calculations';
import { cn } from '@/utils/cn';

interface CrewCardProps {
  member: CrewMember;
  workload: ChefWorkload;
  onInspect: (member: CrewMember) => void;
  onEdit: (member: CrewMember) => void;
  onDelete: (member: CrewMember) => void;
  onToggleAvailability: (member: CrewMember) => void;
  canEdit?: boolean;
  canRemove?: boolean;
  /** Its details are open. */
  selected?: boolean;
}

export function CrewCard({
  member,
  workload,
  onInspect,
  onEdit,
  onDelete,
  onToggleAvailability,
  canEdit = true,
  canRemove = true,
  selected = false,
}: CrewCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const hasOverdue = workload.overdueCount > 0;
  const isUnavailable = member.isAvailable === false;
  const isOverloaded = workload.status === 'OVERLOADED';
  const visibleSkills = member.skills.slice(0, 3);
  const extraSkillsCount = Math.max(0, member.skills.length - 3);

  return (
    <Card
      variant="editorial"
      className={cn(
        'relative h-full p-4 sm:p-5 flex flex-col justify-between transition-[box-shadow,translate] duration-150 lg:hover:-translate-y-0.5 lg:hover:shadow-[3px_3px_0px_#292827]',
        selected && 'shadow-[3px_3px_0px_#C83E32]',
        hasOverdue && 'border-[#C83E32]/75',
        isUnavailable && 'opacity-85',
      )}
    >
      <div>
        {isUnavailable && (
          <div className="mb-3 -mt-1 flex items-center justify-between gap-2 rounded-[4px] border border-[#292827] bg-[#292827] px-2.5 py-1.5 text-[#F5EEDC]">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider">
              <UserX className="h-3.5 w-3.5 text-[#C83E32]" aria-hidden="true" />
              UNAVAILABLE
            </span>
            <span className="text-[11px] text-[#F5EEDC]/75 truncate max-w-[140px]">
              {member.unavailabilityReason ?? 'Off the line'}
            </span>
          </div>
        )}

        {/* Overdue priority indicator near the top of the card */}
        {hasOverdue && (
          <div className="mb-3 -mt-1 flex items-center justify-between gap-2 rounded-[4px] border border-[#C83E32]/35 bg-[#F7E1DE]/80 px-2.5 py-1.5">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#9E2A20]">
              <AlertTriangle className="h-3.5 w-3.5 text-[#C83E32]" aria-hidden="true" />
              OVERDUE
            </span>
            <span className="font-mono text-[11px] font-semibold tabular-nums text-[#9E2A20]">
              {workload.overdueCount} order{workload.overdueCount === 1 ? '' : 's'}
            </span>
          </div>
        )}

        {/* Header: full name & role + single three-dot overflow menu */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-3 min-w-0">
            <Avatar
              initials={getInitials(member.name)}
              name={member.name}
              size="md"
              tone={hasOverdue || isOverloaded ? 'tomato' : 'charcoal'}
            />
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-[#292827] leading-snug break-words">
                {member.name}
              </h3>
              <p className="text-xs font-medium text-[#B03227] leading-snug break-words">
                {member.role}
              </p>
            </div>
          </div>

          {canEdit && (
          <div ref={menuContainerRef} className="relative shrink-0">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label={`Actions for ${member.name}`}
              className="tap press max-lg:-mt-2 max-lg:-mr-2 inline-flex h-8 w-8 items-center justify-center rounded-[5px] text-[#54514C] hover:bg-[#EAE0C8] hover:text-[#292827] cursor-pointer"
            >
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label={`Manage ${member.name}`}
                className="pop-in origin-top-right absolute right-0 mt-1 w-48 lg:w-40 z-30 rounded-[6px] border border-[#292827] bg-[#FAF6EC] py-1 shadow-[3px_3px_0px_#292827]"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onEdit(member);
                  }}
                  className="w-full px-3 py-2 max-lg:min-h-11 text-left text-xs font-medium text-[#292827] hover:bg-[#EAE0C8] flex items-center gap-2 cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5 text-[#54514C]" aria-hidden="true" />
                  <span>Edit member</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onToggleAvailability(member);
                  }}
                  className="w-full px-3 py-2 max-lg:min-h-11 text-left text-xs font-medium text-[#292827] hover:bg-[#EAE0C8] flex items-center gap-2 cursor-pointer"
                >
                  {isUnavailable ? (
                    <>
                      <UserCheck className="h-3.5 w-3.5 text-[#2F6F4E]" aria-hidden="true" />
                      <span>Mark available</span>
                    </>
                  ) : (
                    <>
                      <UserX className="h-3.5 w-3.5 text-[#875C0C]" aria-hidden="true" />
                      <span>Mark unavailable</span>
                    </>
                  )}
                </button>
                {canRemove && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onDelete(member);
                  }}
                  className="w-full px-3 py-2 max-lg:min-h-11 text-left text-xs font-medium text-[#9E2A20] hover:bg-[#F7E1DE] flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5 text-[#C83E32]" aria-hidden="true" />
                  <span>Delete member</span>
                </button>
                )}
              </div>
            )}
          </div>
          )}
        </div>

        <p className="mt-3 text-xs font-semibold text-[#292827]">{member.specialty}</p>
        {member.description && (
          <p className="mt-1 text-xs text-[#54514C] leading-relaxed line-clamp-2">
            {member.description}
          </p>
        )}

        {/* Max 3 skill tags + compact +N overflow chip */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {visibleSkills.map((skill) => (
            <Badge key={skill} variant="neutral" className="px-1.5 py-0.5 text-[11px]">
              {skill}
            </Badge>
          ))}
          {extraSkillsCount > 0 && (
            <Badge
              variant="outline"
              mono
              className="px-1.5 py-0.5 text-[11px] text-[#54514C]"
            >
              +{extraSkillsCount}
            </Badge>
          )}
        </div>
      </div>

      <div className="mt-5 pt-3.5 border-t border-dashed border-[#292827]/20 space-y-3">
        <CrewWorkloadBar activeCount={workload.activeCount} status={workload.status} />

        <div className="flex items-center justify-between text-xs pt-1">
          <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
            <span className="text-[#22543A] font-medium">{workload.servedCount} served</span>
            {workload.activeCount === 0 && (
              <span className="text-[#66625C]">Ready for orders</span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onInspect(member)}
            className="tap inline-flex items-center justify-end gap-1 text-xs font-semibold text-[#292827] hover:text-[#B03227] cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Inspect</span>
          </button>
        </div>
      </div>
    </Card>
  );
}
