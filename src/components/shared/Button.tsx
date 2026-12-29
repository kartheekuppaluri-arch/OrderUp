import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/utils/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#C83E32] text-[#F5EEDC] border border-[#292827] shadow-[3px_3px_0px_#292827] hover:bg-[#B03227] hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[4px_4px_0px_#292827] active:translate-x-[1px] active:translate-y-[1px] active:shadow-[1px_1px_0px_#292827]',
  secondary:
    'bg-[#292827] text-[#F5EEDC] border border-[#292827] hover:bg-[#3B3937] active:bg-[#1C1B1A]',
  outline:
    'bg-[#FAF6EC] text-[#292827] border border-[#292827] hover:bg-[#EAE0C8] active:bg-[#DDD0B4]',
  ghost:
    'bg-transparent text-[#292827] border border-transparent hover:bg-[#292827]/8 active:bg-[#292827]/14',
  destructive:
    'bg-[#991B1B] text-[#F5EEDC] border border-[#292827] hover:bg-[#7F1D1D] active:bg-[#651515]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-[5px]',
  md: 'h-10 px-4 text-sm gap-2 rounded-[6px]',
  lg: 'h-12 px-6 text-base gap-2.5 rounded-[6px]',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  leftIcon,
  rightIcon,
  children,
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={cn(
        'inline-flex items-center justify-center font-medium transition-all duration-150 cursor-pointer select-none',
        'focus-visible:outline-2 focus-visible:outline-[#C83E32] focus-visible:outline-offset-2',
        'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        leftIcon && <span className="inline-flex shrink-0">{leftIcon}</span>
      )}
      <span>{children}</span>
      {!loading && rightIcon && <span className="inline-flex shrink-0">{rightIcon}</span>}
    </button>
  );
}
