import type { WorkspaceAnalytics } from '@/utils/analytics';
import { Card } from '@/components/shared/Card';

interface AnalyticsSectionProps {
  analytics: WorkspaceAnalytics;
}

const STATUS_BAR_COLOR: Record<string, string> = {
  todo: 'bg-[#292827]/65',
  'in-progress': 'bg-[#C48A1E]',
  served: 'bg-[#2F6F4E]',
};

const PRIORITY_BAR_COLOR: Record<string, string> = {
  urgent: 'bg-[#C83E32]',
  high: 'bg-[#C48A1E]',
  medium: 'bg-[#292827]/75',
  low: 'bg-[#76726C]',
};

export function AnalyticsSection({ analytics }: AnalyticsSectionProps) {
  const maxActiveCrew = Math.max(1, ...analytics.crewWorkload.map((c) => c.activeCount));

  return (
    <section aria-labelledby="analytics-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="analytics-heading" className="font-editorial text-2xl text-[#292827]">
          Workspace Analytics
        </h2>
        <span className="font-mono text-[11px] uppercase tracking-wider text-[#76726C]">
          Live Snapshot • {analytics.totalOrders} Total Orders
        </span>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {/* Orders by Status */}
        <Card variant="editorial" className="p-5">
          <h3 className="font-editorial text-lg text-[#292827] mb-3">Orders by Status</h3>
          {analytics.totalOrders === 0 ? (
            <p className="text-xs text-[#76726C] py-4">No orders to chart yet.</p>
          ) : (
            <div className="space-y-3">
              {analytics.byStatus.map((item) => (
                <div key={item.key}>
                  <div className="flex justify-between font-mono text-xs tabular-nums mb-1">
                    <span className="text-[#292827] font-medium">{item.label}</span>
                    <span className="text-[#54514C]">
                      {item.count} ({item.percentage}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#EAE0C8] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${STATUS_BAR_COLOR[item.key] ?? 'bg-[#292827]'}`}
                      style={{ width: `${item.percentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Orders by Priority */}
        <Card variant="editorial" className="p-5">
          <h3 className="font-editorial text-lg text-[#292827] mb-3">Orders by Priority</h3>
          {analytics.totalOrders === 0 ? (
            <p className="text-xs text-[#76726C] py-4">No orders to chart yet.</p>
          ) : (
            <div className="space-y-3">
              {analytics.byPriority.map((item) => (
                <div key={item.key}>
                  <div className="flex justify-between font-mono text-xs tabular-nums mb-1">
                    <span className="text-[#292827] font-medium">{item.label}</span>
                    <span className="text-[#54514C]">
                      {item.count} ({item.percentage}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#EAE0C8] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${PRIORITY_BAR_COLOR[item.key] ?? 'bg-[#292827]'}`}
                      style={{ width: `${item.percentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Project Completion Comparison */}
        <Card variant="editorial" className="p-5">
          <h3 className="font-editorial text-lg text-[#292827] mb-3">
            Project Completion Comparison
          </h3>
          {analytics.projectCompletion.length === 0 ? (
            <p className="text-xs text-[#76726C] py-4">No projects in workspace.</p>
          ) : (
            <div className="space-y-3">
              {analytics.projectCompletion.map((proj) => (
                <div key={proj.projectId}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-[#292827] truncate pr-2">{proj.name}</span>
                    <span className="font-mono text-[#54514C] tabular-nums shrink-0">
                      {proj.servedOrders}/{proj.totalOrders} ({proj.completionPercentage}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#EAE0C8] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#292827]"
                      style={{ width: `${proj.completionPercentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Crew Workload Distribution */}
        <Card variant="editorial" className="p-5">
          <h3 className="font-editorial text-lg text-[#292827] mb-3">
            Crew Workload Distribution
          </h3>
          {analytics.crewWorkload.length === 0 ? (
            <p className="text-xs text-[#76726C] py-4">No crew members in workspace.</p>
          ) : (
            <div className="space-y-3">
              {analytics.crewWorkload.map((chef) => {
                const widthPct = Math.round((chef.activeCount / maxActiveCrew) * 100);
                return (
                  <div key={chef.memberId}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium text-[#292827] truncate pr-2">{chef.name}</span>
                      <span className="font-mono text-[#54514C] tabular-nums shrink-0">
                        {chef.activeCount} active • {chef.servedCount} served
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#EAE0C8] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          chef.activeCount >= 5 ? 'bg-[#C83E32]' : 'bg-[#292827]'
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </section>
  );
}
