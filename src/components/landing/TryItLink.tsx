import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

interface TryItLinkProps {
  to: string;
  state?: unknown;
  onDark?: boolean;
  children: ReactNode;
}

/** From an explanation on the landing page straight to the real thing in the app. */
export function TryItLink({ to, state, onDark = false, children }: TryItLinkProps) {
  return (
    <Link
      to={to}
      state={state}
      className={`group inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold underline decoration-1 underline-offset-4 ${
        onDark ? 'text-[#F5EEDC] hover:text-[#F3B0A8]' : 'text-[#B03227] hover:text-[#9E2A20]'
      }`}
    >
      {children}
      <ArrowRight
        className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
        aria-hidden="true"
      />
    </Link>
  );
}
