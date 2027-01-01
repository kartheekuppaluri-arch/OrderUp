import type { ReactNode } from 'react';
import { Ban, Calendar, FolderKanban, Pencil, Trash2, Unlock, User } from 'lucide-react';
import type { CrewMember, Order, OrderStatus, Project } from '@/types';
import { DialogActions, Modal } from '@/components/shared/Modal';
import { Badge } from '@/components/shared/Badge';
import { Button } from '@/components/shared/Button';
import { DateNote } from '@/components/shared/DateNote';
import { useRights } from '@/store/clubContext';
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
  /** Takes the order or says yes to an offer, or gives it back with null. Only in a shared club. */
  onAssign?: (order: Order, memberId: string | null) => void;
  /** Shown below the order, such as its checklist and comments in a shared club. */
  children?: ReactNode;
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
  onAssign,
  children,
}: OrderDetailModalProps) {
  const rights = useRights();
  const order = useRetained(current);
  if (!order) return null;

  const mayWork = rights.work(order);
  const overdue = isOrderOverdue(order);
  const isHeldUp = overdue && Boolean(order.excused);
  const viaPass = Boolean(order.needsCheck) && !rights.runs(order.projectId);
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
          {isHeldUp && (
            <Badge variant="mustard" mono>
              Held up
            </Badge>
          )}
          {order.atPass && (
            <Badge variant="outline" mono>
              On The Pass
            </Badge>
          )}
          {overdue && !isHeldUp && (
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
              {assignee && order.isOffered && (
                <span className="font-normal text-[#54514C]"> (offered, not taken yet)</span>
              )}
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
                  disabled={!mayWork}
                  onClick={() => onMoveStatus(order.id, btn.value)}
                  className={`press min-h-11 rounded-[5px] border px-2 py-2 text-xs font-semibold transition-colors ${mayWork ? 'cursor-pointer' : 'cursor-not-allowed'} ${
                    active
                      ? 'bg-[#292827] text-[#F5EEDC] border-[#292827]'
                      : 'bg-[#F5EEDC] text-[#292827] border-[#292827]/25 hover:bg-[#EAE0C8]'
                  }`}
                >
                  {viaPass && btn.value === 'served' && !active ? 'The Pass' : btn.label}
                </button>
              );
            })}
          </div>
          {isHeldUp && (
            <p className="mt-2 text-xs text-[#54514C]">
              Someone said in time that something was missing, so this is held up, not burnt.
            </p>
          )}
          {!mayWork && (
            <p className="mt-2 text-xs text-[#54514C]">
              {order.assigneeId
                ? `This is ${assignee?.name ?? 'someone else'}'s order. They, the event lead or an organiser can change it.`
                : 'Nobody has this yet. Take it, then you can move it.'}
            </p>
          )}
        </div>

        {children}

        <DialogActions className="justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {rights.runs(order.projectId) && (
            <Button
              variant="destructive"
              size="sm"
              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              onClick={() => onDelete(order)}
            >
              Delete
            </Button>
            )}

            {mayWork && order.status !== 'served' && (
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

          <div className="flex flex-wrap items-center gap-2">
          {onAssign && rights.me && order.status !== 'served' && (order.assigneeId === null || (order.isOffered && order.assigneeId === rights.me)) && (
            <Button
              variant={mayWork && !order.isOffered ? 'outline' : 'primary'}
              size="sm"
              onClick={() => onAssign(order, rights.me)}
            >
              I&apos;ll take it
            </Button>
          )}
          {onAssign && rights.me && order.status !== 'served' && order.assigneeId === rights.me && (
            <Button variant="outline" size="sm" onClick={() => onAssign(order, null)}>
              {order.isOffered ? 'Not me' : 'Give it back'}
            </Button>
          )}
          {mayWork && (
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Pencil className="h-3.5 w-3.5" />}
            onClick={() => onEdit(order)}
          >
            Edit Order
          </Button>
          )}
          </div>
        </DialogActions>
      </div>
    </Modal>
  );
}
