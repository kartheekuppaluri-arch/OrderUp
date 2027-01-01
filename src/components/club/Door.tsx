import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from '@/components/shared/BrandMark';

interface DoorProps {
  title: string;
  lead?: ReactNode;
  children?: ReactNode;
}

/** The pages before you are inside a kitchen: one slip of paper, one thing to do. */
export function Door({ title, lead, children }: DoorProps) {
  return (
    <div className="paper-canvas flex min-h-dvh flex-col items-center px-4 py-8 text-[#292827] sm:py-14">
      <Link to="/" aria-label="Return to ORDER UP landing page" className="tap inline-flex items-center">
        <BrandMark size="sm" />
      </Link>
      <main className="paper-slip mt-8 w-full max-w-md rounded-[3px] border border-[#292827] px-5 py-6 shadow-[4px_4px_0px_#292827] sm:px-7 sm:py-8">
        <h1 className="font-editorial text-3xl leading-tight break-words">{title}</h1>
        {lead && <div className="mt-2 text-sm leading-relaxed text-[#54514C]">{lead}</div>}
        {children && (
          <>
            <div className="perforation mt-5" aria-hidden="true" />
            <div className="pt-5">{children}</div>
          </>
        )}
      </main>
    </div>
  );
}

export function DoorWaiting({ children }: { children: string }) {
  return (
    <div className="paper-canvas flex min-h-dvh items-center justify-center p-6">
      <p role="status" className="font-mono text-xs uppercase tracking-[0.14em] text-[#54514C]">
        {children}
      </p>
    </div>
  );
}

export function Problem({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-[4px] border border-[#C83E32] bg-[#F7E1DE] px-3 py-2 text-sm">
      {children}
    </p>
  );
}
