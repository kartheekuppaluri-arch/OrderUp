import type { ReactNode } from 'react';
import { Badge } from '@/components/shared/Badge';

interface PageHeaderProps {
  title: string;
  description?: string;
  eyebrow?: string;
  actions?: ReactNode;
}

export function PageHeader({ title, description, eyebrow, actions }: PageHeaderProps) {
  return (
    <header className="border-b border-[#292827]/12 pb-5 mb-6 sm:mb-8">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          {eyebrow && (
            <div className="mb-2">
              <Badge variant="outline" mono>
                {eyebrow}
              </Badge>
            </div>
          )}
          <h1 className="font-editorial text-3xl sm:text-4xl text-[#292827] leading-tight">
            {title}
          </h1>
          {description && (
            <p className="mt-1.5 text-sm sm:text-base text-[#54514C] max-w-2xl">{description}</p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
      </div>
    </header>
  );
}
