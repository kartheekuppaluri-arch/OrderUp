import { Ban, Calendar, FolderKanban, Pencil, Trash2, Unlock, User } from 'lucide-react';
import type { CrewMember, Order, OrderStatus, Project } from '@/types';
import { DialogActions, Modal } from '@/components/shared/Modal';
import { Badge } from '@/components/shared/Badge';
import { Button } from '@/components/shared/Button';
import { DateNote } from '@/components/shared/DateNote';
import { useRetained } from '@/hooks/useRetained';
import { formatShortDate, isOrderOverdue } from '@/utils/dateUtils';

interface OrderDetailModalProps {
  order: Order | null;
  project?: Project;
  assignee?: CrewMember;
  onClose: () => void;
  onEdit: (order: Order) => void;
  onDelete: (order: Order) => void;
  onMoveStatus: (orderId: string, status: OrderStatus) => void;
  onBlock: (order: Order) => void;
  onUnblock: (orderId: string) => void;
}

const STATUS_BUTTONS: Array<{ value: OrderStatus; label: string }> = [
  { value: 'todo', label: 'To Do' },
  { value: 'in-progress', label: 'In Progress' },
  { value: 'served', label: 'Served' },
];

export function OrderDetailModal({
  order: current,
  project,
  assignee,
  onClose,
  onEdit,
  onDelete,
  onMoveStatus,
  onBlock,
  onUnblock,
}: OrderDetailModalProps) {
  const order = useRetained(current);
  if (!order) return null;

  const overdue = isOrderOverdue(order);
  const isBlocked = Boolean(order.isBlocked) && order.status !== 'served';

  return (
    <Modal
      open={Boolean(current)}
      onClose={onClose}
      title={order.title}
      subtitle={`${order.ticketNumber} • ${project?.name ?? 'Unknown Project'}`}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="charcoal" mono>
            {order.ticketNumber}
          </Badge>
          <Badge variant={order.priority === 'urgent' ? 'tomato' : 'mustard'} mono>
            {order.priority}
          </Badge>
          {isBlocked && (
            <Badge variant="charcoal" mono>
              86&apos;D / Blocked
            </Badge>
          )}
          {overdue && (
            <span className="-rotate-2 inline-flex items-center rounded-[2px] border border-[#C83E32] bg-[#F7E1DE] px-2 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#9E2A20]">
              LATE
            </span>
          )}
        </div>

        {isBlocked && (
          <div className="rounded-[6px] border border-[#292827] bg-[#EAE0C8]/75 p-3.5 text-xs space-y-1">
            <p className="font-semibold text-[#9E2A20]">
              86&apos;d Reason: {order.blockedReason ?? 'Blocked'}
            </p>
            {order.blockedNote && <p className="text-[#292827]">{order.blockedNote}</p>}
          </div>
        )}

        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-[#66625C] mb-1">
            Order Notes
          </p>
          <p className="text-sm text-[#292827] leading-relaxed">
            {order.description || 'No additional notes provided for this order.'}
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-3 rounded-[6px] border border-[#292827]/15 bg-[#F5EEDC] p-3.5 text-xs">
          <div>
            <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-[#66625C]">
              <FolderKanban className="h-3 w-3" aria-hidden="true" />
              Project
            </span>
            <p className="mt-1 font-semibold text-[#292827]">{project?.name ?? '—'}</p>
          </div>
          <div>
            <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-[#66625C]">
              <User className="h-3 w-3" aria-hidden="true" />
              Assigned Chef
            </span>
            <p className="mt-1 font-semibold text-[#292827]">
              {assignee ? assignee.name : 'Unassigned'}
            </p>
          </div>
          <div>
            <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-[#66625C]">
              <Calendar className="h-3 w-3" aria-hidden="true" />
              Deadline
            </span>
            <p className={`mt-1 font-mono font-semibold ${overdue ? 'text-[#C83E32] underline decoration-wavy' : 'text-[#292827]'}`}>
              {formatShortDate(order.dueDate)}
            </p>
            {order.status !== 'served' && <DateNote date={order.dueDate} />}
          </div>
        </div>

        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-[#66625C] mb-2">
            Kitchen Station Status
          </p>
          <div className="grid grid-cols-3 gap-2">
            {STATUS_BUTTONS.map((btn) => {
              const active = order.status === btn.value;
              return (
                <button
                  key={btn.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onMoveStatus(order.id, btn.value)}
                  className={`press min-h-11 rounded-[5px] border px-2 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#292827] text-[#F5EEDC] border-[#292827]'
                      : 'bg-[#F5EEDC] text-[#292827] border-[#292827]/25 hover:bg-[#EAE0C8]'
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>
        </div>

        <DialogActions className="justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="destructive"
              size="sm"
              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              onClick={() => onDelete(order)}
            >
              Delete
            </Button>

            {order.status !== 'served' && (
              isBlocked ? (
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Unlock className="h-3.5 w-3.5" />}
                  onClick={() => onUnblock(order.id)}
                >
                  Unblock
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Ban className="h-3.5 w-3.5" />}
                  onClick={() => onBlock(order)}
                >
                  86 (Block)
                </Button>
              )
            )}
          </div>

          <Button
            variant="primary"
            size="sm"
            leftIcon={<Pencil className="h-3.5 w-3.5" />}
            onClick={() => onEdit(order)}
          >
            Edit Order
          </Button>
        </DialogActions>
      </div>
    </Modal>
  );
}
