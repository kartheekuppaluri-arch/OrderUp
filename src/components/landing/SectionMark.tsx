import { cn } from '@/utils/cn';

interface SectionMarkProps {
  number: string;
  children: string;
  onDark?: boolean;
  className?: string;
}

/** A folio, like a page number in a magazine: it says where you are and stays out of the title's way. */
export function SectionMark({ number, children, onDark = false, className }: SectionMarkProps) {
  return (
    <p
      className={cn(
        'mb-5 flex items-center gap-3 text-sm font-medium lg:mb-7',
        onDark ? 'text-[#F5EEDC]/75' : 'text-[#54514C]',
        className,
      )}
    >
      <span className={cn('font-mono text-xs', onDark ? 'text-[#F3B0A8]' : 'text-[#B03227]')}>{number}</span>
      <span className={cn('h-px w-8', onDark ? 'bg-[#F5EEDC]/35' : 'bg-[#292827]/35')} aria-hidden="true" />
      {children}
    </p>
  );
}
