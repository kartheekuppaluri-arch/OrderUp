import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Flame,
  Info,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge, type BadgeVariant } from '@/components/shared/Badge';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { Button } from '@/components/shared/Button';
import { Card } from '@/components/shared/Card';
import { EventDetailsModal } from '@/components/events/EventDetailsModal';
import { CountUp } from '@/components/shared/CountUp';
import { ProgressBar } from '@/components/shared/ProgressBar';
import { WeatherPanel } from '@/components/intelligence/WeatherPanel';
import { AnalyticsSection } from '@/components/intelligence/AnalyticsSection';
import { useKitchenStore } from '@/store/useKitchenStore';
import { computeWorkspaceAnalytics } from '@/utils/analytics';
import { calculateProjectReadiness, type ReadinessStatus } from '@/utils/intelligence';
import { useSchedule } from '@/hooks/useSchedule';
import { buildScheduleInsights } from '@/utils/schedule';
import { formatShortDate } from '@/utils/dateUtils';

const STATUS_BADGE: Record<ReadinessStatus, { variant: BadgeVariant; barColor: string }> = {
  READY: { variant: 'herb', barColor: 'bg-[#2F6F4E]' },
  'NEEDS ATTENTION': { variant: 'mustard', barColor: 'bg-[#C48A1E]' },
  'AT RISK': { variant: 'tomato', barColor: 'bg-[#C83E32]' },
  'LIMITED DATA': { variant: 'neutral', barColor: 'bg-[#66625C]' },
};

export function IntelligencePage() {
  const path = useKitchenPath();
  const projects = useKitchenStore((state) => state.projects);
  const orders = useKitchenStore((state) => state.orders);
  const crew = useKitchenStore((state) => state.crew);
  const storeSelectedProject = useKitchenStore((state) => state.selectedProjectId);

  const [selectedId, setSelectedId] = useState<string>(
    storeSelectedProject && storeSelectedProject !== 'all'
      ? storeSelectedProject
      : projects[0]?.id ?? 'all',
  );

  const selectedProject = useMemo(
    () => (selectedId === 'all' ? null : projects.find((p) => p.id === selectedId) ?? null),
    [selectedId, projects],
  );

  const readiness = useMemo(
    () => calculateProjectReadiness(selectedProject, orders, crew),
    [selectedProject, orders, crew],
  );

  const schedule = useSchedule();
  const insights = useMemo(() => {
    const rank = { critical: 0, warning: 1, info: 2 };
    const scope = selectedProject ? [selectedProject] : projects;
    return [...readiness.insights, ...buildScheduleInsights(scope, orders, schedule)].sort(
      (a, b) => rank[a.severity] - rank[b.severity],
    );
  }, [readiness, selectedProject, projects, orders, schedule]);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const analytics = useMemo(
    () => computeWorkspaceAnalytics(orders, projects, crew),
    [orders, projects, crew],
  );

  const badgeStyle = STATUS_BADGE[readiness.status];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Station 04"
        title="Kitchen Intelligence"
        description="See how ready each event is, what is holding it up, the weather for the day, and how the work is spread."
        actions={
          <div className="flex w-full min-w-0 items-center gap-2">
            <label htmlFor="intel-project" className="font-mono text-xs uppercase text-[#54514C]">
              Scope:
            </label>
            <select
              id="intel-project"
              value={selectedProject ? selectedProject.id : 'all'}
              onChange={(e) => setSelectedId(e.target.value)}
              className="min-w-0 flex-1 rounded-[5px] border border-[#292827]/30 bg-[#FAF6EC] px-3 py-2 text-sm font-medium text-[#292827] focus:border-[#C83E32]"
            >
              <option value="all">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {/* Readiness Score & Breakdown */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <Card variant="dark" className="lg:col-span-5 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#F5EEDC]/15">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-[#C83E32]" aria-hidden="true" />
              <span className="font-mono text-xs uppercase tracking-wider text-[#F5EEDC]/80">
                Kitchen Rush Score
              </span>
            </div>
            <Badge
              key={readiness.status}
              variant={badgeStyle.variant}
              mono
              className={readiness.status === 'READY' ? undefined : 're-ink'}
            >
              {readiness.status}
            </Badge>
          </div>

          <div className="mt-5 flex items-baseline justify-between gap-4">
            <div>
              <p className="text-xs text-[#F5EEDC]/70">{readiness.projectName}</p>
              <p className="mt-1 font-editorial text-5xl text-[#F5EEDC] tabular-nums">
                {readiness.insufficientData ? '—' : <CountUp value={readiness.score} />}
                {!readiness.insufficientData && (
                  <span className="text-2xl text-[#F5EEDC]/60"> / 100</span>
                )}
              </p>
            </div>
            {readiness.deadline && (
              <div className="text-right font-mono text-[11px] text-[#F5EEDC]/75">
                <div>Target Date</div>
                <div className="font-semibold text-[#F5EEDC]">
                  {formatShortDate(readiness.deadline)}
                </div>
              </div>
            )}
          </div>

          <ProgressBar
            value={readiness.insufficientData ? 0 : readiness.score}
            className="mt-4"
            trackClassName="bg-[#45423F]"
            barClassName={badgeStyle.barColor}
          />

          <p className="mt-4 text-xs text-[#F5EEDC]/85 leading-relaxed">
            {readiness.summaryText}
          </p>

          {!readiness.insufficientData && (
            <div className="mt-5 pt-4 border-t border-[#F5EEDC]/15 space-y-2 font-mono text-[11px] tabular-nums">
              <div className="flex justify-between text-[#F5EEDC]/80">
                <span>Order Completion (35%)</span>
                <span>{readiness.breakdown.completionScore} / 35</span>
              </div>
              <div className="flex justify-between text-[#F5EEDC]/80">
                <span>Overdue Health (25%)</span>
                <span>{readiness.breakdown.overdueScore} / 25</span>
              </div>
              <div className="flex justify-between text-[#F5EEDC]/80">
                <span>Urgent/High Health (15%)</span>
                <span>{readiness.breakdown.urgentPendingScore} / 15</span>
              </div>
              <div className="flex justify-between text-[#F5EEDC]/80">
                <span>Deadline Pressure (15%)</span>
                <span>{readiness.breakdown.deadlinePressureScore} / 15</span>
              </div>
              <div className="flex justify-between text-[#F5EEDC]/80">
                <span>Crew Balance (10%)</span>
                <span>{readiness.breakdown.workloadBalanceScore} / 10</span>
              </div>
            </div>
          )}
        </Card>

        {/* Actionable Insights + Weather */}
        <div className="lg:col-span-7 space-y-5">
          <Card variant="editorial" className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-dashed border-[#292827]/20">
              <h2 className="font-editorial text-xl text-[#292827]">Actionable Insights</h2>
              <span className="font-mono text-[11px] text-[#66625C]">
                {insights.length} item{insights.length === 1 ? '' : 's'}
              </span>
            </div>

            <ul className="mt-4 space-y-3">
              {insights.map((insight) => {
                const Icon =
                  insight.severity === 'critical'
                    ? AlertTriangle
                    : insight.id === 'all-served'
                      ? CheckCircle2
                      : Info;
                const iconColor =
                  insight.severity === 'critical'
                    ? 'text-[#C83E32]'
                    : insight.severity === 'warning'
                      ? 'text-[#C48A1E]'
                      : insight.id === 'all-served'
                        ? 'text-[#2F6F4E]'
                        : 'text-[#66625C]';

                return (
                  <li
                    key={insight.id}
                    className="rounded-[6px] border border-[#292827]/15 bg-[#F5EEDC]/75 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <Icon className={`h-4 w-4 shrink-0 mt-0.5 ${iconColor}`} aria-hidden="true" />
                        <div>
                          <p className="text-sm font-semibold text-[#292827]">{insight.title}</p>
                          <p className="mt-0.5 text-xs text-[#54514C]">{insight.explanation}</p>
                          <p className="mt-1.5 text-xs font-medium text-[#292827]">
                            Next: {insight.suggestedAction}
                          </p>
                        </div>
                      </div>

                      <Link
                        to={path(insight.linkTo)}
                        aria-label={`Go: ${insight.suggestedAction}`}
                        className="tap inline-flex items-center justify-center gap-1 text-xs font-semibold text-[#B03227] hover:underline shrink-0"
                      >
                        <span>Go</span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>

          {selectedProject ? (
            <>
              <Button
                variant="outline"
                size="sm"
                className="max-sm:w-full"
                leftIcon={<CalendarDays className="h-3.5 w-3.5" />}
                onClick={() => setDetailsOpen(true)}
              >
                Event schedule, venue &amp; sign-up
              </Button>
              <WeatherPanel project={selectedProject} />
            </>
          ) : (
            <Card variant="surface" className="p-5">
              <p className="text-xs text-[#54514C]">
                Select an individual project from the Scope menu above to inspect its Open-Meteo
                outdoor event weather forecast.
              </p>
            </Card>
          )}
        </div>
      </div>

      <EventDetailsModal
        projectId={detailsOpen && selectedProject ? selectedProject.id : null}
        onClose={() => setDetailsOpen(false)}
      />

      {/* Live Workspace Analytics */}
      <AnalyticsSection analytics={analytics} />
    </div>
  );
}
