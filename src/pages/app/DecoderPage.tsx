import { MessageSquareText } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { PhasePlaceholder } from '@/components/shared/PhasePlaceholder';

export function DecoderPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Station 05"
        title="Message Decoder"
        description="Turn chaotic group chats into actionable orders—with human review before anything hits the board."
      />
      <PhasePlaceholder
        phase="Phase 3"
        title="Group Chat to Structured Orders"
        description="Paste messy WhatsApp or Discord threads to extract proposed tasks, suggested assignees, and deadlines—always reviewed and confirmed by you before creation."
        icon={<MessageSquareText className="h-5 w-5" aria-hidden="true" />}
        plannedItems={[
          'Parse informal messages into structured draft orders',
          'Detect suggested crew assignees and relative dates',
          'Side-by-side human review & edit before publishing',
          'Batch approval straight into the Kitchen board',
        ]}
      />
    </div>
  );
}
