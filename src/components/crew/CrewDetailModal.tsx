import { ArrowRight } from 'lucide-react';
import type { ChefWorkload, CrewMember, Order, Project } from '@/types';
import { Modal } from '@/components/shared/Modal';
import { Badge } from '@/components/shared/Badge';
import { CrewWorkloadBar } from '@/components/shared/CrewWorkloadBar';
import { useRetained } from '@/hooks/useRetained';
import { formatShortDate, isOrderOverdue } from '@/utils/dateUtils';

interface CrewDetailModalProps {
  member: CrewMember | null;
  workload: ChefWorkload | null;
  orders: Order[];
  projects: Project[];
  onClose: () => void;
  onOpenOrderInKitchen: (order: Order) => void;
}

export function CrewDetailModal({
  member: currentMember,
  workload: currentWorkload,
  orders,
  projects,
  onClose,
  onOpenOrderInKitchen,
}: CrewDetailModalProps) {
  const member = useRetained(currentMember);
  const workload = useRetained(currentWorkload);
  if (!member || !workload) return null;

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const memberOrders = orders.filter((o) => o.assigneeId === member.id);

  return (
    <Modal
      open={Boolean(currentMember)}
      onClose={onClose}
      title={member.name}
      subtitle={`${member.role} • ${member.specialty}`}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-5">
        <div className="rounded-[6px] border border-[#292827]/18 bg-[#F5EEDC] p-4 space-y-3">
          {member.description && (
            <p className="text-xs text-[#54514C] leading-relaxed">{member.description}</p>
          )}
          <div className="flex flex-wrap gap-1.5">
            {member.skills.map((skill) => (
              <Badge key={skill} variant="neutral">
                {skill}
              </Badge>
            ))}
          </div>
          <CrewWorkloadBar activeCount={workload.activeCount} status={workload.status} />
          <div className="grid grid-cols-4 gap-2 pt-1 text-center font-mono text-xs">
            <div className="rounded-[4px] bg-[#FAF6EC] p-2 border border-[#292827]/10">
              <div className="text-[10px] text-[#66625C] uppercase">To Do</div>
              <div className="mt-0.5 font-semibold text-[#292827]">{workload.todoCount}</div>
            </div>
            <div className="rounded-[4px] bg-[#FAF6EC] p-2 border border-[#292827]/10">
              <div className="text-[10px] text-[#66625C] uppercase">Cooking</div>
              <div className="mt-0.5 font-semibold text-[#292827]">{workload.inProgressCount}</div>
            </div>
            <div className="rounded-[4px] bg-[#FAF6EC] p-2 border border-[#292827]/10">
              <div className="text-[10px] text-[#66625C] uppercase">Served</div>
              <div className="mt-0.5 font-semibold text-[#22543A]">{workload.servedCount}</div>
            </div>
            <div className="rounded-[4px] bg-[#FAF6EC] p-2 border border-[#292827]/10">
              <div className="text-[10px] text-[#66625C] uppercase">Overdue</div>
              <div className="mt-0.5 font-semibold text-[#C83E32]">{workload.overdueCount}</div>
            </div>
          </div>
        </div>

        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-[#66625C] mb-2.5">
            Assigned Orders ({memberOrders.length})
          </p>

          {memberOrders.length === 0 ? (
            <div className="rounded-[6px] border border-dashed border-[#292827]/20 py-8 text-center text-xs text-[#66625C]">
              No orders assigned to {member.name} yet.
            </div>
          ) : (
            <div className="space-y-2">
              {memberOrders.map((order) => {
                const overdue = isOrderOverdue(order);
                const project = projectMap.get(order.projectId);
                return (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => onOpenOrderInKitchen(order)}
                    className="press w-full text-left rounded-[6px] border border-[#292827]/18 bg-[#F5EEDC]/70 hover:bg-[#EAE0C8] px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-[#54514C]">
                          {order.ticketNumber}
                        </span>
                        <Badge
                          variant={
                            order.status === 'served'
                              ? 'herb'
                              : overdue
                                ? 'tomato'
                                : 'neutral'
                          }
                          mono
                        >
                          {order.status}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-sm font-medium text-[#292827] truncate">
                        {order.title}
                      </p>
                      <p className="text-[11px] text-[#66625C]">
                        {project?.name ?? 'Unknown Project'} • Due {formatShortDate(order.dueDate)}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-[#54514C]" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
