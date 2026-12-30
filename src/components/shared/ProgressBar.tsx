import { motion } from 'motion/react';
import { cn } from '@/utils/cn';
import { EASE_PAPER } from '@/utils/motion';

interface ProgressBarProps {
  /** 0 to 100. Always print the number next to the bar as well. */
  value: number;
  barClassName?: string;
  trackClassName?: string;
  className?: string;
  delay?: number;
}

/** Slides its fill into place with a transform, so animating it never causes layout work. */
export function ProgressBar({
  value,
  barClassName = 'bg-[#292827]',
  trackClassName = 'bg-[#EAE0C8]',
  className,
  delay = 0,
}: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, value));
  return (
    <div
      className={cn('h-2.5 w-full overflow-hidden rounded-full', trackClassName, className)}
      aria-hidden="true"
    >
      <motion.div
        className={cn('h-full w-full rounded-full transition-colors duration-300', barClassName)}
        initial={{ x: '-100%' }}
        animate={{ x: `${clamped - 100}%` }}
        transition={{ duration: 1.1, ease: EASE_PAPER, delay }}
      />
    </div>
  );
}
