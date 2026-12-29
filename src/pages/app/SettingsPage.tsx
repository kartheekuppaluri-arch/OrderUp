import { Settings } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/shared/Card';
import { Badge } from '@/components/shared/Badge';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';

export function SettingsPage() {
  const workspace = useWorkspaceStore((state) => state.workspace);

  return (
    <div>
      <PageHeader
        eyebrow="Configuration"
        title="Settings"
        description="Workspace identity and configuration for your club kitchen."
      />

      <div className="grid gap-5 max-w-3xl">
        <Card variant="editorial" className="p-6">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-dashed border-[#292827]/20">
            <div className="flex items-center gap-2.5">
              <Settings className="h-4 w-4 text-[#C83E32]" aria-hidden="true" />
              <h2 className="font-editorial text-xl text-[#292827]">Workspace Details</h2>
            </div>
            <Badge variant="neutral" mono>
              Read-only in Phase 1
            </Badge>
          </div>

          <dl className="mt-4 grid sm:grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="font-mono text-[11px] uppercase tracking-wider text-[#76726C]">
                Organisation Name
              </dt>
              <dd className="mt-1 font-medium text-[#292827]">{workspace.name}</dd>
            </div>
            <div>
              <dt className="font-mono text-[11px] uppercase tracking-wider text-[#76726C]">
                Workspace ID
              </dt>
              <dd className="mt-1 font-mono text-xs text-[#54514C]">{workspace.id}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="font-mono text-[11px] uppercase tracking-wider text-[#76726C]">
                Tagline
              </dt>
              <dd className="mt-1 text-[#54514C]">{workspace.tagline}</dd>
            </div>
          </dl>
        </Card>
      </div>
    </div>
  );
}
