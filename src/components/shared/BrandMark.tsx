import { UtensilsCrossed } from 'lucide-react';
import { cn } from '@/utils/cn';

interface BrandMarkProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  className?: string;
}

export function BrandMark({
  variant = 'dark',
  size = 'md',
  showTagline = false,
  className,
}: BrandMarkProps) {
  const isLightText = variant === 'light';

  const boxSizes = {
    sm: 'h-7 w-7',
    md: 'h-9 w-9',
    lg: 'h-11 w-11',
  };

  const iconSizes = {
    sm: 'h-3.5 w-3.5',
    md: 'h-4 w-4',
    lg: 'h-5 w-5',
  };

  const textSizes = {
    sm: 'text-base',
    md: 'text-xl',
    lg: 'text-2xl',
  };

  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <span
        className={cn(
          'inline-flex items-center justify-center rounded-[4px] border transition-transform duration-150',
          boxSizes[size],
          isLightText
            ? 'border-[#F5EEDC]/30 bg-[#C83E32] text-[#F5EEDC]'
            : 'border-[#292827] bg-[#C83E32] text-[#F5EEDC] shadow-[2px_2px_0px_#292827]',
        )}
        aria-hidden="true"
      >
        <UtensilsCrossed className={iconSizes[size]} strokeWidth={2.2} />
      </span>
      <div className="flex flex-col leading-none">
        <span
          className={cn(
            'font-editorial tracking-tight font-semibold',
            textSizes[size],
            isLightText ? 'text-[#F5EEDC]' : 'text-[#292827]',
          )}
        >
          ORDER <span className="text-[#C83E32]">UP</span>
        </span>
        {showTagline && (
          <span
            className={cn(
              'mt-0.5 font-mono text-[10px] uppercase tracking-[0.14em]',
              isLightText ? 'text-[#F5EEDC]/65' : 'text-[#54514C]',
            )}
          >
            Club Kitchen OS
          </span>
        )}
      </div>
    </div>
  );
}
