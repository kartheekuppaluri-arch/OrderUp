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
    'bg-[#C83E32] text-[#F5EEDC] border border-[#292827] shadow-[3px_3px_0px_#292827] hover:bg-[#B03227] hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[4px_4px_0px_#292827] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[1px_1px_0px_#292827]',
  secondary:
    'bg-[#292827] text-[#F5EEDC] border border-[#292827] hover:bg-[#3B3937] active:bg-[#1C1B1A] active:translate-y-[1px]',
  outline:
    'bg-[#FAF6EC] text-[#292827] border border-[#292827] hover:bg-[#EAE0C8] active:bg-[#DDD0B4] active:translate-y-[1px]',
  ghost:
    'bg-transparent text-[#292827] border border-transparent hover:bg-[#292827]/8 active:bg-[#292827]/14',
  destructive:
    'bg-[#991B1B] text-[#F5EEDC] border border-[#292827] hover:bg-[#7F1D1D] active:bg-[#651515] active:translate-y-[1px]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-8 py-1 max-lg:min-h-11 max-lg:text-sm px-3 text-xs gap-1.5 rounded-[5px]',
  md: 'min-h-10 py-1.5 max-lg:min-h-11 px-4 text-sm gap-2 rounded-[6px]',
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
        'inline-flex items-center justify-center font-medium transition-[background-color,box-shadow,translate] duration-150 cursor-pointer select-none',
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
