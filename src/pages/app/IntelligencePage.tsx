import { Flame } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { PhasePlaceholder } from '@/components/shared/PhasePlaceholder';

export function IntelligencePage() {
  return (
    <div>
      <PageHeader
        eyebrow="Station 04"
        title="Kitchen Intelligence"
        description="Is everything ready before the big day? Real-time readiness computed from actual orders."
      />
      <PhasePlaceholder
        phase="Phase 3"
        title="Kitchen Rush & Event Readiness Intelligence"
        description="Kitchen Intelligence will compute transparent readiness scores, highlight overdue or unassigned blockers, and surface data-backed analytics without hardcoded numbers."
        icon={<Flame className="h-5 w-5" aria-hidden="true" />}
        plannedItems={[
          'Explainable Kitchen Rush readiness score per event',
          'Deadline pressure & bottleneck detection',
          'Live charts powered by actual workspace orders',
          'Actionable pre-event checklist & weather context',
        ]}
      />
    </div>
  );
}
