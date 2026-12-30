import { motion } from 'motion/react';
import { cn } from '@/utils/cn';
import { useCalmMotion } from '@/utils/motion';

interface InkStampProps {
  children: string;
  tone?: 'tomato' | 'charcoal';
  size?: 'sm' | 'md' | 'lg';
  /** Resting angle in degrees. */
  rotate?: number;
  /** Play the impact when mounting. Leave false for stamps that were already on the paper. */
  land?: boolean;
  /** A small side-to-side shake after the impact. */
  shake?: boolean;
  /** Wait until scrolled into view before landing. */
  whenVisible?: boolean;
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'px-1.5 py-px text-[11px] border-2 tracking-[0.12em]',
  md: 'px-2.5 py-0.5 text-base border-[3px] tracking-[0.16em]',
  lg: 'px-5 py-1.5 text-2xl sm:text-3xl border-4 tracking-[0.18em]',
};

/** A rubber stamp: uneven ink comes from the `.ink` mask, the impact from a short scale. */
export function InkStamp({
  children,
  tone = 'tomato',
  size = 'md',
  rotate = -8,
  land = false,
  shake = false,
  whenVisible = false,
  className,
}: InkStampProps) {
  const calm = useCalmMotion();
  const rest = { opacity: 0.92, scale: 1, rotate, x: 0 };
  const impact = {
    // Lands, presses in, then the ink settles
    opacity: [0, 1, 1, 0.92],
    scale: [1.9, 0.94, 1.02, 1],
    rotate: [rotate - 7, rotate, rotate, rotate],
    x: shake ? [0, -3, 3, 0] : 0,
    transition: { duration: 0.65, times: [0, 0.42, 0.68, 1], ease: 'easeOut' as const },
  };
  const play = land && !calm;

  return (
    <motion.span
      initial={play ? { opacity: 0, scale: 1.9, rotate: rotate - 7 } : rest}
      animate={whenVisible && play ? undefined : play ? impact : rest}
      whileInView={whenVisible && play ? impact : undefined}
      viewport={{ once: true, amount: 0.8 }}
      // Peels off by its corner when the reason for it is gone
      exit={{
        opacity: 0,
        rotate: rotate + 16,
        x: 10,
        y: -10,
        transition: { duration: calm ? 0 : 0.38, ease: 'easeIn' },
      }}
      style={{ transformOrigin: '50% 50%' }}
      className={cn(
        'ink inline-flex items-center justify-center rounded-[4px] font-mono font-bold uppercase leading-tight select-none',
        tone === 'tomato' ? 'border-[#B8352A] text-[#B8352A]' : 'border-[#292827] text-[#292827]',
        size === 'sm' && 'ink-fine',
        SIZE_CLASSES[size],
        className,
      )}
    >
      {children}
    </motion.span>
  );
}
