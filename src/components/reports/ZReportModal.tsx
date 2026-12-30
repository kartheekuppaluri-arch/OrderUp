import { useMemo, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { Copy, Download, Printer } from 'lucide-react';
import { toast } from 'sonner';
import type { Project } from '@/types';
import { DialogActions, Modal } from '@/components/shared/Modal';
import { Button } from '@/components/shared/Button';
import { Badge } from '@/components/shared/Badge';
import { useKitchenStore } from '@/store/useKitchenStore';
import { formatZReportPlainText, generateZReport } from '@/utils/zReport';
import { formatRelativeTimestamp } from '@/utils/dateUtils';
import { downloadTextFile } from '@/utils/download';
import { DURATION, EASE_PAPER, useCalmMotion } from '@/utils/motion';

interface ZReportModalProps {
  open: boolean;
  onClose: () => void;
  project: Project | null;
}

function ReceiptSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t-2 border-dashed border-[#292827]/35 pt-3.5">
      <h4 className="mb-2.5 font-mono text-xs font-semibold uppercase tracking-[0.1em] text-[#292827]">
        {title}
      </h4>
      {children}
    </section>
  );
}

export function ZReportModal({ open, onClose, project }: ZReportModalProps) {
  const orders = useKitchenStore((state) => state.orders);
  const crew = useKitchenStore((state) => state.crew);
  const activity = useKitchenStore((state) => state.activity);

  const calm = useCalmMotion();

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

  const handleDownload = () => {
    const scope = report.projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    downloadTextFile(`z-report-${scope || 'workspace'}.txt`, formatZReportPlainText(report), 'text/plain');
    toast.success('Downloaded the Z-Report.');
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
      {/* The roll feeds out from the top; the full report is in the page from the start */}
      <div className="no-print mx-auto h-2 max-w-xl rounded-full bg-[#292827]" aria-hidden="true" />
      <div className="mx-auto mb-5 max-w-[34.5rem] drop-shadow-[0_2px_3px_rgba(41,40,39,0.22)]">
      <motion.div
        initial={calm ? false : { clipPath: 'inset(0% 0% 100% 0%)', y: -10 }}
        animate={{
          clipPath: 'inset(0% 0% 0% 0%)',
          y: 0,
          transitionEnd: { clipPath: 'none' },
        }}
        transition={{ duration: DURATION.receipt, ease: EASE_PAPER, delay: 0.12 }}
        className="z-report-printable thermal space-y-4 px-4 pt-6 pb-7 sm:px-7"
      >
        {/* Receipt header */}
        <div className="flex flex-col items-center gap-2 text-center">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#54514C]">
              ORDER UP • SHIFT SUMMARY
            </p>
            <h3 className="mt-1 font-editorial text-2xl text-[#292827] break-words">{report.projectName}</h3>
          </div>
          <div className="flex flex-wrap justify-center gap-x-2 font-mono text-[11px] text-[#54514C]">
            <div>Generated</div>
            <div className="font-semibold text-[#292827]">
              {new Date(report.generatedAt).toLocaleString()}
            </div>
          </div>
        </div>

        {/* Overview & Deadline Health */}
        <ReceiptSection title="Project Overview">
          <div className="space-y-2">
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
        </ReceiptSection>

        <ReceiptSection title="Deadline & Priority Health">
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs tabular-nums">
              <div className="rounded-[4px] bg-[#F7E1DE]/70 p-2">
                <div className="text-[11px] text-[#9E2A20]">Overdue</div>
                <div className="font-bold text-[#9E2A20]">
                  {report.deadlineHealth.overdueOrders}
                </div>
              </div>
              <div className="rounded-[4px] bg-[#F9EED6]/80 p-2">
                <div className="text-[11px] text-[#875C0C]">Due &le;3d</div>
                <div className="font-bold text-[#875C0C]">
                  {report.deadlineHealth.dueSoonOrders}
                </div>
              </div>
              <div className="rounded-[4px] bg-[#EAE0C8]/70 p-2">
                <div className="text-[11px] text-[#54514C]">Upcoming</div>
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
        </ReceiptSection>

        {/* Crew Summary */}
        <ReceiptSection title={`Crew Summary (${report.crewSummary.totalCrew} Members)`}>
          <div className="mb-2">
            <div className="flex items-center gap-2 font-mono text-[11px]">
              <span>Unassigned: {report.crewSummary.unassignedOrders}</span>
              {report.crewSummary.unavailableCount > 0 && (
                <Badge variant="charcoal" mono>
                  {report.crewSummary.unavailableCount} Unavailable
                </Badge>
              )}
            </div>
          </div>
          <div className="grid gap-1 text-xs">
            {report.crewSummary.activeByMember.map((m) => (
              <div
                key={m.name}
                className="flex items-baseline justify-between gap-3 border-b border-dotted border-[#292827]/30 py-1"
              >
                <span className="font-medium text-[#292827]">
                  {m.name}
                  {!m.isAvailable && (
                    <span className="ml-1.5 font-mono text-[11px] text-[#C83E32]">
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
        </ReceiptSection>

        {/* Key Observations */}
        <ReceiptSection title="Shift Observations (Current State)">
          <ul className="space-y-1.5 text-xs text-[#292827]">
            {report.insights.map((insight) => (
              <li key={insight} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#C83E32] shrink-0" />
                <span>{insight}</span>
              </li>
            ))}
          </ul>
        </ReceiptSection>

        {/* Historical Activity */}
        <ReceiptSection title="Recent Recorded Activity">
          {report.recentActivity.length === 0 ? (
            <p className="text-xs text-[#66625C]">
              No activity events recorded for this scope yet.
            </p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {report.recentActivity.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-baseline justify-between gap-3 text-[#292827]"
                >
                  <span className="min-w-0 break-words">{entry.description}</span>
                  <span className="font-mono text-[11px] text-[#66625C] shrink-0">
                    {formatRelativeTimestamp(entry.timestamp)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </ReceiptSection>
        <p className="border-t-2 border-dashed border-[#292827]/35 pt-3.5 text-center font-mono text-[11px] uppercase tracking-[0.14em] text-[#54514C]">
          End of report
        </p>
      </motion.div>
      </div>

      {/* Actions (hidden on print) */}
      <DialogActions>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Copy className="h-3.5 w-3.5" />}
            onClick={handleCopy}
          >
            Copy for Chat
          </Button>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Download className="h-3.5 w-3.5" />}
            onClick={handleDownload}
          >
            Download
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Printer className="h-3.5 w-3.5" />}
            onClick={handlePrint}
          >
            Print Report
          </Button>
      </DialogActions>
    </Modal>
  );
}
