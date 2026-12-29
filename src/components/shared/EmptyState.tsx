import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'rounded-[8px] border border-dashed border-[#292827]/25 bg-[#FAF6EC]/70 px-6 py-10 text-center flex flex-col items-center justify-center',
        className,
      )}
    >
      {icon && (
        <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-[6px] border border-[#292827]/20 bg-[#EAE0C8] text-[#292827]">
          {icon}
        </div>
      )}
      <h3 className="font-editorial text-xl text-[#292827]">{title}</h3>
      <p className="mt-1.5 text-sm text-[#54514C] max-w-md leading-relaxed">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
