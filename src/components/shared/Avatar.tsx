import { cn } from '@/utils/cn';

interface AvatarProps {
  initials: string;
  name: string;
  size?: 'xs' | 'sm' | 'md';
  tone?: 'charcoal' | 'tomato' | 'cream';
  className?: string;
}

const SIZE_CLASSES = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-7 w-7 text-[11px]',
  md: 'h-9 w-9 text-xs',
};

const TONE_CLASSES = {
  charcoal: 'bg-[#292827] text-[#F5EEDC] border-[#292827]',
  tomato: 'bg-[#C83E32] text-[#F5EEDC] border-[#292827]',
  cream: 'bg-[#EAE0C8] text-[#292827] border-[#292827]/30',
};

export function Avatar({
  initials,
  name,
  size = 'sm',
  tone = 'charcoal',
  className,
}: AvatarProps) {
  return (
    <span
      title={name}
      aria-label={name}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full border font-mono font-semibold uppercase select-none',
        SIZE_CLASSES[size],
        TONE_CLASSES[tone],
        className,
      )}
    >
      {initials}
    </span>
  );
}
