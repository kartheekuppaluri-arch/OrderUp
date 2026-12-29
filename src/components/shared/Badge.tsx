import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export type BadgeVariant = 'neutral' | 'tomato' | 'charcoal' | 'herb' | 'mustard' | 'outline';

interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  mono?: boolean;
  className?: string;
}

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-[#EAE0C8] text-[#292827] border-[#292827]/15',
  tomato: 'bg-[#F7E1DE] text-[#9E2A20] border-[#C83E32]/30',
  charcoal: 'bg-[#292827] text-[#F5EEDC] border-[#292827]',
  herb: 'bg-[#DFEDE4] text-[#22543A] border-[#2F6F4E]/30',
  mustard: 'bg-[#F9EED6] text-[#875C0C] border-[#C48A1E]/35',
  outline: 'bg-transparent text-[#292827] border-[#292827]/40',
};

export function Badge({ children, variant = 'neutral', mono = false, className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-[3px] border px-2 py-0.5 text-[11px] font-medium leading-tight tracking-wide',
        mono && 'font-mono uppercase',
        BADGE_CLASSES[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}
