import type { ReactNode } from 'react';
import { Layers } from 'lucide-react';
import { Badge } from './Badge';
import { Card } from './Card';

interface PhasePlaceholderProps {
  phase: 'Phase 2' | 'Phase 3';
  title: string;
  description: string;
  plannedItems: string[];
  icon?: ReactNode;
}

export function PhasePlaceholder({
  phase,
  title,
  description,
  plannedItems,
  icon,
}: PhasePlaceholderProps) {
  return (
    <Card variant="editorial" className="p-6 sm:p-8 max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-dashed border-[#292827]/25">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-[6px] border border-[#292827] bg-[#EAE0C8] text-[#292827]">
            {icon ?? <Layers className="h-5 w-5" aria-hidden="true" />}
          </span>
          <div>
            <Badge variant={phase === 'Phase 2' ? 'tomato' : 'charcoal'} mono>
              {phase} Roadmap
            </Badge>
            <h2 className="mt-1 font-editorial text-xl sm:text-2xl text-[#292827]">{title}</h2>
          </div>
        </div>
        <span className="font-mono text-[11px] uppercase tracking-wider text-[#76726C]">
          Foundation Shell Active
        </span>
      </div>

      <p className="mt-5 text-sm sm:text-base text-[#54514C] leading-relaxed">{description}</p>

      <div className="mt-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#76726C] mb-3">
          Scheduled for {phase}
        </p>
        <ul className="grid sm:grid-cols-2 gap-2.5">
          {plannedItems.map((item) => (
            <li
              key={item}
              className="flex items-start gap-2.5 rounded-[5px] border border-[#292827]/15 bg-[#F5EEDC]/70 px-3.5 py-2.5 text-sm text-[#292827]"
            >
              <span
                className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C83E32]"
                aria-hidden="true"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
