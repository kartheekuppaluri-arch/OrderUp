import { Users } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { PhasePlaceholder } from '@/components/shared/PhasePlaceholder';

export function CrewPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Station 03"
        title="Crew"
        description="See who is on the line, balance club responsibilities, and prevent silent overload."
      />
      <PhasePlaceholder
        phase="Phase 2"
        title="Crew Roster & Smart Assignment"
        description="Crew management will give club leads transparent visibility into every member's active orders, capacity, and role across events."
        icon={<Users className="h-5 w-5" aria-hidden="true" />}
        plannedItems={[
          'Club member directory with roles & specialties',
          'Per-member active order count and workload balance',
          'Explainable smart-assignment recommendations',
          'Instant filtering of orders by assigned chef',
        ]}
      />
    </div>
  );
}
