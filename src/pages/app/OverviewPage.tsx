import { Link } from 'react-router-dom';
import { ArrowRight, ChefHat, Users, Flame, MessageSquareText } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/shared/Card';
import { Badge } from '@/components/shared/Badge';
import { Button } from '@/components/shared/Button';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';

const STATION_CARDS = [
  {
    title: 'Kitchen Board',
    path: '/app/kitchen',
    phase: 'Phase 2',
    icon: ChefHat,
    summary: 'Every order, every deadline, every chef. Structured task columns and priorities.',
  },
  {
    title: 'Crew & Workload',
    path: '/app/crew',
    phase: 'Phase 2',
    icon: Users,
    summary: 'Transparent member assignments and smart workload distribution.',
  },
  {
    title: 'Kitchen Intelligence',
    path: '/app/intelligence',
    phase: 'Phase 3',
    icon: Flame,
    summary: 'Kitchen Rush readiness scores, deadline risk alerts, and real workspace analytics.',
  },
  {
    title: 'Message Decoder',
    path: '/app/decoder',
    phase: 'Phase 3',
    icon: MessageSquareText,
    summary: 'Turn chaotic club group chats into reviewable, structured orders.',
  },
];

export function OverviewPage() {
  const workspace = useWorkspaceStore((state) => state.workspace);

  return (
    <div>
      <PageHeader
        eyebrow="Workspace Overview"
        title={workspace.name}
        description={workspace.tagline}
        actions={
          <Link to="/app/kitchen">
            <Button variant="primary" size="md" rightIcon={<ArrowRight className="h-4 w-4" />}>
              Inspect Kitchen
            </Button>
          </Link>
        }
      />

      <div className="grid gap-5 md:grid-cols-3 mb-8">
        <Card variant="editorial" className="p-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#76726C]">
            Workspace Identity
          </p>
          <p className="mt-2 font-editorial text-2xl text-[#292827]">{workspace.name}</p>
          <p className="mt-1 text-xs text-[#54514C]">
            Sample student technical society configured for Phase 1.
          </p>
        </Card>

        <Card variant="editorial" className="p-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#76726C]">
            Application Phase
          </p>
          <div className="mt-2 flex items-center gap-2">
            <span className="font-editorial text-2xl text-[#292827]">Phase 01</span>
            <Badge variant="tomato" mono>
              Foundation
            </Badge>
          </div>
          <p className="mt-1 text-xs text-[#54514C]">
            Visual identity, shell routing, and reusable component system.
          </p>
        </Card>

        <Card variant="dark" className="p-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#F5EEDC]/65">
            Next Milestone
          </p>
          <p className="mt-2 font-editorial text-2xl text-[#F5EEDC]">Core Product</p>
          <p className="mt-1 text-xs text-[#F5EEDC]/75">
            Projects, orders, Kitchen board, Crew & local persistence in Phase 2.
          </p>
        </Card>
      </div>

      <section aria-labelledby="stations-heading">
        <div className="flex items-center justify-between mb-4">
          <h2 id="stations-heading" className="font-editorial text-2xl text-[#292827]">
            Kitchen Stations
          </h2>
          <span className="font-mono text-xs text-[#76726C]">All routes active</span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {STATION_CARDS.map((station) => {
            const Icon = station.icon;
            return (
              <Link
                key={station.path}
                to={station.path}
                className="group block rounded-[8px] border border-[#292827]/20 bg-[#FAF6EC] p-5 transition-all duration-150 hover:border-[#292827] hover:shadow-[3px_3px_0px_#292827]"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-[5px] border border-[#292827]/20 bg-[#F5EEDC] text-[#292827] group-hover:bg-[#C83E32] group-hover:text-[#F5EEDC] group-hover:border-[#292827] transition-colors">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <Badge variant={station.phase === 'Phase 2' ? 'tomato' : 'neutral'} mono>
                    {station.phase}
                  </Badge>
                </div>
                <h3 className="mt-4 text-base font-semibold text-[#292827] flex items-center justify-between">
                  <span>{station.title}</span>
                  <ArrowRight
                    className="h-4 w-4 text-[#76726C] group-hover:text-[#C83E32] group-hover:translate-x-0.5 transition-all"
                    aria-hidden="true"
                  />
                </h3>
                <p className="mt-1.5 text-sm text-[#54514C] leading-relaxed">{station.summary}</p>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
