import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/utils/cn';

export type CardVariant = 'surface' | 'ticket' | 'editorial' | 'dark';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  children: ReactNode;
}

const CARD_CLASSES: Record<CardVariant, string> = {
  surface: 'bg-[#FAF6EC] text-[#292827] border border-[#292827]/15 rounded-[8px]',
  ticket:
    'bg-[#FAF6EC] text-[#292827] border border-[#292827] rounded-[3px] shadow-[3px_3px_0px_#292827]',
  editorial: 'bg-[#FAF6EC] text-[#292827] border border-[#292827]/80 rounded-[2px]',
  dark: 'bg-[#292827] text-[#F5EEDC] border border-[#F5EEDC]/15 rounded-[8px]',
};

export function Card({ variant = 'surface', children, className, ...props }: CardProps) {
  return (
    <div className={cn(CARD_CLASSES[variant], className)} {...props}>
      {children}
    </div>
  );
}
