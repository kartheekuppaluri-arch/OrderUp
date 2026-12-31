import { CalendarX2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useSchedule } from '@/hooks/useSchedule';
import { getDateFlags } from '@/utils/schedule';
import { paper } from '@/utils/motion';
import { cn } from '@/utils/cn';

interface DateNoteProps {
  date: string | null;
  className?: string;
}

/** One quiet line under a date that lands on a holiday, a closed date or a weekend. */
export function DateNote({ date, className }: DateNoteProps) {
  const flags = getDateFlags(date, useSchedule());
  const strong = flags.some((flag) => flag.strong);

  return (
    <div role="status">
      {flags.length > 0 && (
        <motion.p
          key={date}
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={paper}
          className={cn(
            'mt-1.5 flex items-start gap-1.5 text-xs',
            strong ? 'font-medium text-[#875C0C]' : 'text-[#54514C]',
            className,
          )}
        >
          <CalendarX2 className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">
            {strong ? 'Falls on ' : 'This is a '}
            {flags.map((flag) => flag.label).join(', ')}
          </span>
        </motion.p>
      )}
    </div>
  );
}
