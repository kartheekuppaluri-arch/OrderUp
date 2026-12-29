import { ChefHat } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { PhasePlaceholder } from '@/components/shared/PhasePlaceholder';

export function KitchenPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Station 02"
        title="Kitchen"
        description="Every order, every deadline, every chef. Your entire workflow in one place."
      />
      <PhasePlaceholder
        phase="Phase 2"
        title="Interactive Kitchen Board & Order Management"
        description="The full Kitchen task board will live here—organizing club deliverables across To Do, In Progress, and Served columns with drag-and-drop, project filtering, and order creation."
        icon={<ChefHat className="h-5 w-5" aria-hidden="true" />}
        plannedItems={[
          'Multi-project order filtering and sorting',
          'Drag-and-drop To Do / In Progress / Served board',
          'Order ticket creation, priority tags & deadlines',
          'Activity history & local state persistence',
        ]}
      />
    </div>
  );
}
