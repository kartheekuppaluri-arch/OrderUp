import { AnimatePresence, motion } from 'motion/react';
import { Ban, CheckCircle2, Unlock } from 'lucide-react';
import type { CrewMember, Order, Project } from '@/types';
import { Badge } from '@/components/shared/Badge';
import { Button } from '@/components/shared/Button';
import { Card } from '@/components/shared/Card';
import { InkStamp } from '@/components/shared/InkStamp';
import { useRights } from '@/store/clubContext';
import { formatRelativeTimestamp } from '@/utils/dateUtils';
import { paper } from '@/utils/motion';

interface EightySixedBoardProps {
  blockedOrders: Order[];
  projects: Project[];
  crew: CrewMember[];
  onUnblock: (orderId: string) => void;
  onInspectOrder: (order: Order) => void;
}

export function EightySixedBoard({
  blockedOrders,
  projects,
  crew,
  onUnblock,
  onInspectOrder,
}: EightySixedBoardProps) {
  const rights = useRights();
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const crewMap = new Map(crew.map((c) => [c.id, c]));

  return (
    <section aria-labelledby="eighty-sixed-heading" className="mt-8">
      <Card variant="editorial" className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-dashed border-[#292827]/20">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] border border-[#292827] bg-[#292827] text-[#F5EEDC]">
              <Ban className="h-4 w-4 text-[#C83E32]" aria-hidden="true" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="eighty-sixed-heading" className="font-editorial text-xl text-[#292827]">
                  The 86&apos;d Board
                </h2>
                <Badge variant={blockedOrders.length > 0 ? 'tomato' : 'herb'} mono>
                  {blockedOrders.length} Blocked
                </Badge>
              </div>
              <p className="text-xs text-[#54514C]">
                Orders temporarily off the line due to external blockers or missing resources.
              </p>
            </div>
          </div>
        </div>

        {blockedOrders.length === 0 ? (
          <div className="mt-4 rounded-[6px] border border-dashed border-[#2F6F4E]/35 bg-[#DFEDE4]/45 px-4 py-5 flex items-center gap-3 text-xs text-[#22543A]">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>Kitchen is clear</strong> — no 86&apos;d orders right now. Every active
              ticket can progress normally.
            </span>
          </div>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <AnimatePresence initial={false} mode="popLayout">
            {blockedOrders.map((order) => {
              const project = projectMap.get(order.projectId);
              const chef = order.assigneeId ? crewMap.get(order.assigneeId) : undefined;
              return (
                <motion.div
                  key={order.id}
                  layout="position"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8, rotate: 1.5 }}
                  transition={paper}
                  className="paper-slip rounded-[3px] border border-[#292827] p-3.5 flex flex-col justify-between gap-3 shadow-[2px_2px_0px_#292827]"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[#54514C]">
                        {order.ticketNumber} • {project?.name ?? 'Unknown Project'}
                      </span>
                      <InkStamp size="sm" rotate={-5}>
                        86&apos;D
                      </InkStamp>
                    </div>

                    <button
                      type="button"
                      onClick={() => onInspectOrder(order)}
                      className="mt-1.5 text-left max-lg:min-h-11 text-sm font-semibold text-[#292827] hover:text-[#C83E32] cursor-pointer"
                    >
                      {order.title}
                    </button>

                    <p className="mt-1 text-xs font-medium text-[#9E2A20]">
                      Reason: {order.blockedReason ?? 'Blocked'}
                    </p>
                    {order.blockedNote && (
                      <p className="mt-1 text-xs text-[#54514C]">{order.blockedNote}</p>
                    )}
                  </div>

                  <div className="pt-2.5 border-t border-dashed border-[#292827]/20 flex flex-wrap items-center justify-between gap-2">
                    <div className="font-mono text-[11px] text-[#54514C]">
                      <span>{chef ? chef.name : 'Unassigned'}</span>
                      {order.blockedAt && (
                        <span> • Blocked {formatRelativeTimestamp(order.blockedAt)}</span>
                      )}
                    </div>

                    {rights.work(order) && (
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<Unlock className="h-3.5 w-3.5" />}
                      onClick={() => onUnblock(order.id)}
                    >
                      Unblock
                    </Button>
                    )}
                  </div>
                </motion.div>
              );
            })}
            </AnimatePresence>
          </div>
        )}
      </Card>
    </section>
  );
}
