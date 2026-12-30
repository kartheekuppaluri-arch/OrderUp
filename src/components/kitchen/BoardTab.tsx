import { useDroppable } from '@dnd-kit/core';
import type { OrderStatus } from '@/types';
import { cn } from '@/utils/cn';

interface BoardTabProps {
  status: OrderStatus;
  title: string;
  count: number;
  active: boolean;
  onSelect: (status: OrderStatus) => void;
}

/** Column selector for phones and tablets. A held ticket can also be dropped on it. */
export function BoardTab({ status, title, count, active, onSelect }: BoardTabProps) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <button
      ref={setNodeRef}
      type="button"
      aria-pressed={active}
      aria-label={`Show ${title}, ${count} order${count === 1 ? '' : 's'}`}
      onClick={() => onSelect(status)}
      className={cn(
        'press flex min-h-12 min-w-0 cursor-pointer items-center justify-center gap-1 min-[360px]:gap-1.5 rounded-[5px] border px-1 text-[13px] font-semibold',
        isOver
          ? 'border-[#C83E32] bg-[#F7E1DE] text-[#9E2A20]'
          : active
            ? 'border-[#292827] bg-[#292827] text-[#F5EEDC]'
            : 'border-transparent text-[#292827]',
      )}
    >
      <span className="truncate">{title}</span>
      <span
        key={count}
        className={cn(
          're-ink rounded-[3px] px-1 min-[360px]:px-1.5 font-mono text-xs tabular-nums',
          active && !isOver ? 'bg-[#F5EEDC] text-[#292827]' : 'bg-[#292827]/10',
        )}
      >
        {count}
      </span>
    </button>
  );
}
