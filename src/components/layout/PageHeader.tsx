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
    <header className="border-b border-[#292827]/15 pb-5 mb-5 sm:mb-8">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between xl:gap-8">
        <div className="min-w-0">
          {eyebrow && (
            <div className="mb-2">
              <Badge variant="outline" mono>
                {eyebrow}
              </Badge>
            </div>
          )}
          <h1 className="font-editorial text-[2rem] sm:text-4xl text-[#292827] leading-tight break-words">
            {title}
          </h1>
          {description && (
            <p className="mt-1.5 text-sm sm:text-base text-[#54514C] max-w-2xl">{description}</p>
          )}
        </div>
        {/* Phones: actions share full-width rows, two at most side by side */}
        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 xl:shrink-0 max-sm:[&>*]:min-w-[calc(50%-5px)] max-sm:[&>*]:flex-1 max-sm:[&>a>button]:w-full">
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}
