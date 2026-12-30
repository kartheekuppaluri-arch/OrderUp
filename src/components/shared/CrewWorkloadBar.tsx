import type { WorkloadStatus } from '@/types';
import { getWorkloadStatus } from '@/utils/calculations';
import { cn } from '@/utils/cn';

interface CrewWorkloadBarProps {
  activeCount: number;
  capacity?: number;
  status?: WorkloadStatus;
  showLabel?: boolean;
  compact?: boolean;
  className?: string;
}

const STATUS_STYLE: Record<WorkloadStatus, string> = {
  IDLE: 'text-[#66625C]',
  AVAILABLE: 'text-[#22543A]',
  BALANCED: 'text-[#292827]',
  HEAVY: 'text-[#875C0C]',
  OVERLOADED: 'text-[#9E2A20]',
};

const SEGMENT_FILL: Record<WorkloadStatus, string> = {
  IDLE: 'bg-[#292827]/40 border-[#292827]/40',
  AVAILABLE: 'bg-[#2F6F4E] border-[#22543A]',
  BALANCED: 'bg-[#292827] border-[#292827]',
  HEAVY: 'bg-[#C48A1E] border-[#875C0C]',
  OVERLOADED: 'bg-[#C83E32] border-[#292827]',
};

export function CrewWorkloadBar({
  activeCount,
  capacity = 5,
  status,
  showLabel = true,
  compact = false,
  className,
}: CrewWorkloadBarProps) {
  const resolvedStatus = status ?? getWorkloadStatus(activeCount);
  const filledSegments = Math.min(capacity, Math.max(0, activeCount));

  return (
    <div className={cn('w-full', className)}>
      <div className="flex items-center justify-between gap-2 mb-1.5 font-mono text-[11px] tabular-nums">
        <span className="uppercase tracking-wider text-[#66625C]">
          Active {activeCount} / {capacity}
          {activeCount > capacity ? '+' : ''}
        </span>
        {showLabel && (
          <span className={cn('font-semibold uppercase tracking-wider', STATUS_STYLE[resolvedStatus])}>
            {resolvedStatus}
          </span>
        )}
      </div>

      <div
        className={cn('grid grid-cols-5 gap-1.5', compact ? 'h-2' : 'h-2.5')}
        role="img"
        aria-label={`Workload ${activeCount} out of ${capacity}, status ${resolvedStatus}`}
      >
        {Array.from({ length: capacity }).map((_, idx) => {
          const filled = idx < filledSegments;
          return (
            <span
              key={idx}
              className={cn(
                'rounded-[2px] border transition-colors duration-300',
                filled
                  ? cn('fill-in', SEGMENT_FILL[resolvedStatus])
                  : 'bg-[#EAE0C8]/75 border-[#292827]/20',
              )}
              style={filled ? { animationDelay: `${idx * 45}ms` } : undefined}
            />
          );
        })}
      </div>
    </div>
  );
}
