import { useMemo } from 'react';
import { Copy, Printer } from 'lucide-react';
import { toast } from 'sonner';
import type { Project } from '@/types';
import { Modal } from '@/components/shared/Modal';
import { Button } from '@/components/shared/Button';
import { Badge } from '@/components/shared/Badge';
import { useKitchenStore } from '@/store/useKitchenStore';
import { formatZReportPlainText, generateZReport } from '@/utils/zReport';
import { formatRelativeTimestamp } from '@/utils/dateUtils';

interface ZReportModalProps {
  open: boolean;
  onClose: () => void;
  project: Project | null;
}

export function ZReportModal({ open, onClose, project }: ZReportModalProps) {
  const orders = useKitchenStore((state) => state.orders);
  const crew = useKitchenStore((state) => state.crew);
  const activity = useKitchenStore((state) => state.activity);

  const report = useMemo(
    () => generateZReport(project, orders, crew, activity),
    [project, orders, crew, activity],
  );

  const handleCopy = async () => {
    const text = formatZReportPlainText(report);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        toast.success('Copied Z-Report summary to clipboard.');
      } else {
        toast.error('Clipboard API unavailable in this browser.');
      }
    } catch {
      toast.error('Could not copy to clipboard.');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="End-of-Shift Z-Report"
      subtitle={`Current snapshot for ${report.projectName}`}
      maxWidthClass="max-w-2xl"
    >
      <div className="z-report-printable space-y-5 font-sans">
        {/* Receipt header */}
        <div className="rounded-[4px] border border-dashed border-[#292827]/35 bg-[#F5EEDC] p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#76726C]">
              ORDER UP • SHIFT SUMMARY
            </p>
            <h3 className="font-editorial text-2xl text-[#292827]">{report.projectName}</h3>
          </div>
          <div className="text-right font-mono text-[11px] text-[#54514C]">
            <div>Generated</div>
            <div className="font-semibold text-[#292827]">
              {new Date(report.generatedAt).toLocaleString()}
            </div>
          </div>
        </div>

        {/* Overview & Deadline Health */}
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="rounded-[6px] border border-[#292827]/18 bg-[#FAF6EC] p-4 space-y-2">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#76726C]">
              Project Overview
            </p>
            <div className="flex items-baseline justify-between">
              <span className="font-editorial text-3xl text-[#292827] tabular-nums">
                {report.overview.completionPercentage}%
              </span>
              <span className="font-mono text-xs text-[#22543A]">
                {report.overview.servedOrders}/{report.overview.totalOrders} Served
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-dashed border-[#292827]/15 font-mono text-[11px] tabular-nums text-[#54514C]">
              <span>To Do: {report.overview.todoOrders}</span>
              <span>Cooking: {report.overview.inProgressOrders}</span>
              <span>Blocked (86&apos;d): {report.overview.blockedOrders}</span>
              <span>Total: {report.overview.totalOrders}</span>
            </div>
          </div>

          <div className="rounded-[6px] border border-[#292827]/18 bg-[#FAF6EC] p-4 space-y-2">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#76726C]">
              Deadline &amp; Priority Health
            </p>
            <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs tabular-nums">
              <div className="rounded-[4px] bg-[#F7E1DE]/70 p-2">
                <div className="text-[10px] text-[#9E2A20]">Overdue</div>
                <div className="font-bold text-[#9E2A20]">
                  {report.deadlineHealth.overdueOrders}
                </div>
              </div>
              <div className="rounded-[4px] bg-[#F9EED6]/80 p-2">
                <div className="text-[10px] text-[#875C0C]">Due &le;3d</div>
                <div className="font-bold text-[#875C0C]">
                  {report.deadlineHealth.dueSoonOrders}
                </div>
              </div>
              <div className="rounded-[4px] bg-[#EAE0C8]/70 p-2">
                <div className="text-[10px] text-[#54514C]">Upcoming</div>
                <div className="font-bold text-[#292827]">
                  {report.deadlineHealth.upcomingOrders}
                </div>
              </div>
            </div>
            <div className="pt-2 border-t border-dashed border-[#292827]/15 font-mono text-[11px] tabular-nums text-[#54514C] flex flex-wrap gap-x-3">
              <span>Urgent: {report.priorityBreakdown.urgent}</span>
              <span>High: {report.priorityBreakdown.high}</span>
              <span>Med: {report.priorityBreakdown.medium}</span>
              <span>Low: {report.priorityBreakdown.low}</span>
            </div>
          </div>
        </div>

        {/* Crew Summary */}
        <div className="rounded-[6px] border border-[#292827]/18 bg-[#FAF6EC] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#76726C]">
              Crew Summary ({report.crewSummary.totalCrew} Members)
            </p>
            <div className="flex items-center gap-2 font-mono text-[11px]">
              <span>Unassigned: {report.crewSummary.unassignedOrders}</span>
              {report.crewSummary.unavailableCount > 0 && (
                <Badge variant="charcoal" mono>
                  {report.crewSummary.unavailableCount} Unavailable
                </Badge>
              )}
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-2 text-xs">
            {report.crewSummary.activeByMember.map((m) => (
              <div
                key={m.name}
                className="flex items-center justify-between rounded-[4px] bg-[#F5EEDC] px-2.5 py-1.5 border border-[#292827]/10"
              >
                <span className="font-medium text-[#292827]">
                  {m.name}
                  {!m.isAvailable && (
                    <span className="ml-1.5 font-mono text-[10px] text-[#C83E32]">
                      (OFF)
                    </span>
                  )}
                </span>
                <span className="font-mono text-[11px] text-[#54514C] tabular-nums">
                  {m.activeCount} active
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Key Observations */}
        <div className="rounded-[6px] border border-[#292827]/18 bg-[#FAF6EC] p-4">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#76726C] mb-2">
            Shift Observations (Current State)
          </p>
          <ul className="space-y-1.5 text-xs text-[#292827]">
            {report.insights.map((insight) => (
              <li key={insight} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#C83E32] shrink-0" />
                <span>{insight}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Historical Activity */}
        <div className="rounded-[6px] border border-[#292827]/18 bg-[#FAF6EC] p-4">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#76726C] mb-2">
            Recent Recorded Activity
          </p>
          {report.recentActivity.length === 0 ? (
            <p className="text-xs text-[#76726C]">
              No activity events recorded for this scope yet.
            </p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {report.recentActivity.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-center justify-between gap-2 text-[#292827]"
                >
                  <span className="truncate">{entry.description}</span>
                  <span className="font-mono text-[10px] text-[#76726C] shrink-0">
                    {formatRelativeTimestamp(entry.timestamp)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Actions (hidden on print) */}
        <div className="no-print pt-3 border-t border-dashed border-[#292827]/20 flex flex-wrap items-center justify-end gap-2.5">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Copy className="h-3.5 w-3.5" />}
            onClick={handleCopy}
          >
            Copy for Chat
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Printer className="h-3.5 w-3.5" />}
            onClick={handlePrint}
          >
            Print Report
          </Button>
        </div>
      </div>
    </Modal>
  );
}
