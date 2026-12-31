import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { BellRing, RotateCcw } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { CountUp } from '@/components/shared/CountUp';
import { ProgressBar } from '@/components/shared/ProgressBar';
import { OrderTicketCard } from '@/components/shared/OrderTicketCard';
import { INITIAL_PREVIEW_ORDERS, RUSH_BLOCKED, RUSH_ORDERS } from '@/data/landingDemoData';
import type { DemoOrder, DemoOrderStatus } from '@/types';
import { cn } from '@/utils/cn';
import { DURATION, EASE_PAPER, printDelay, useCalmMotion } from '@/utils/motion';
import { SectionMark } from './SectionMark';
import { TryItLink } from './TryItLink';

const COLUMNS: Array<{ status: DemoOrderStatus; title: string; accent: string }> = [
  { status: 'todo', title: 'To Do', accent: 'bg-[#EAE0C8] text-[#292827]' },
  { status: 'in_progress', title: 'In Progress', accent: 'bg-[#F9EED6] text-[#875C0C]' },
  { status: 'served', title: 'Served', accent: 'bg-[#DFEDE4] text-[#22543A]' },
];

const NEXT_STATUS: Record<DemoOrderStatus, DemoOrderStatus> = {
  todo: 'in_progress',
  in_progress: 'served',
  served: 'todo',
};

const PROJECTS = ['All Projects', "TechFest '26", 'HackNight 4.0', 'Design Sprint'];

const READINESS_COST: Record<DemoOrderStatus, number> = { todo: 7, in_progress: 4, served: 0 };

/** A simplified score for this sample board; the app weighs real deadlines and workloads. */
function sampleReadiness(orders: DemoOrder[]) {
  const lost = orders.reduce(
    (sum, order) =>
      sum +
      READINESS_COST[order.status] +
      (order.priority === 'urgent' && order.status !== 'served' ? 4 : 0) +
      (order.blockedReason ? 10 : 0),
    0,
  );
  const score = Math.max(0, 100 - lost);
  if (score >= 80) return { score, label: 'Ready', bar: 'bg-[#2F6F4E]' };
  if (score >= 50) return { score, label: 'Needs attention', bar: 'bg-[#C48A1E]' };
  return { score, label: 'At risk', bar: 'bg-[#C83E32]' };
}

/** After the last rush ticket has printed, a beat before one of them gets 86'd. */
const RUSH_BLOCK_MS = (printDelay(RUSH_ORDERS.length - 1) + DURATION.print + 0.6) * 1000;

export function KitchenPreviewSection() {
  const shouldReduceMotion = useCalmMotion();
  const [orders, setOrders] = useState<DemoOrder[]>(INITIAL_PREVIEW_ORDERS);
  const [selectedProject, setSelectedProject] = useState<string>('All Projects');

  const filteredOrders = useMemo(() => {
    if (selectedProject === 'All Projects') return orders;
    return orders.filter((order) => order.project === selectedProject);
  }, [orders, selectedProject]);

  const [servedId, setServedId] = useState<string | null>(null);
  const [rushNote, setRushNote] = useState('');
  const rushTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(rushTimer.current), []);

  const inRush = orders.some((order) => order.id === RUSH_ORDERS[0].id);
  const readiness = sampleReadiness(orders);

  const handleRush = () => {
    setSelectedProject('All Projects');
    setServedId(null);
    setOrders((prev) => [...RUSH_ORDERS, ...prev]);
    setRushNote(`${RUSH_ORDERS.length} new orders, all at once.`);
    rushTimer.current = window.setTimeout(
      () => {
        setOrders((prev) =>
          prev.map((order) =>
            order.id === RUSH_BLOCKED.id && order.status !== 'served'
              ? { ...order, blockedReason: RUSH_BLOCKED.reason }
              : order,
          ),
        );
        setRushNote("One order is 86'd. Clear the blocker and serve a few to recover.");
      },
      shouldReduceMotion ? 0 : RUSH_BLOCK_MS,
    );
  };

  const handleAdvanceStatus = (orderId: string) => {
    const target = orders.find((o) => o.id === orderId);
    if (target?.blockedReason) {
      setOrders((prev) =>
        prev.map((order) => (order.id === orderId ? { ...order, blockedReason: undefined } : order)),
      );
      setRushNote('Blocker cleared. That order can move again.');
      return;
    }
    const isServing = target?.status === 'in_progress';
    setServedId(isServing ? orderId : null);
    setOrders((prev) =>
      prev.map((order) =>
        order.id === orderId ? { ...order, status: NEXT_STATUS[order.status] } : order,
      ),
    );
  };

  const handleReset = () => {
    window.clearTimeout(rushTimer.current);
    setRushNote('');
    setServedId(null);
    setOrders(INITIAL_PREVIEW_ORDERS);
    setSelectedProject('All Projects');
  };

  return (
    <section id="kitchen-preview" className="py-16 sm:py-24 lg:py-32 border-b border-[#292827]/15">
      <div className="page-x">
        <div className="grid gap-x-12 gap-y-5 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
          <SectionMark number="03">The kitchen</SectionMark>
          <h2 className="font-editorial text-[clamp(2.1rem,9vw,3rem)] leading-[1.02] tracking-[-0.03em] text-balance lg:text-[clamp(3rem,4.2vw,4.75rem)] text-[#292827]">
            Bring every order into one kitchen.
          </h2>
          </div>
          <div className="lg:col-span-4 lg:col-start-9">
          <p className="text-base text-[#54514C] leading-[1.6] lg:text-lg">
            Every task is an order with a clear owner, priority, and deadline. Filter by club
            project, move tickets across the line, or simulate a rush and see if you can keep up.
          </p>
          <TryItLink to="/app/kitchen">Open the real Kitchen</TryItLink>
          </div>
        </div>

        {/* Interactive product preview container */}
        <div className="mt-10 rounded-[6px] border-2 lg:mt-14 border-[#292827] bg-[#FAF6EC] shadow-[6px_6px_0px_#292827] overflow-hidden">
          {/* Preview toolbar */}
          <div className="border-b border-[#292827]/15 bg-[#EAE0C8]/65 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="tablist"
              aria-label="Filter preview orders by project"
            >
              {PROJECTS.map((project) => {
                const isSelected = selectedProject === project;
                return (
                  <button
                    key={project}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setSelectedProject(project)}
                    className={cn(
                      'tap relative rounded-[5px] px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                      isSelected
                        ? 'text-[#F5EEDC]'
                        : 'bg-[#FAF6EC] text-[#292827] border border-[#292827]/20 hover:bg-[#F5EEDC]',
                    )}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="landing-preview-tab"
                        transition={
                          shouldReduceMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 190, damping: 26 }
                        }
                        className="absolute inset-0 rounded-[5px] bg-[#292827]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{project}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleRush}
                disabled={inRush}
                leftIcon={<BellRing className="h-3.5 w-3.5" />}
              >
                Simulate a rush
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleReset}
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              >
                Reset demo
              </Button>
            </div>
          </div>

          {/* Sample readiness: reacts to every move on the board */}
          <div className="flex flex-col gap-2 border-b border-[#292827]/15 px-4 py-3 sm:px-6 md:flex-row md:items-center md:gap-5">
            <p className="flex items-baseline gap-2 text-sm text-[#292827]">
              <span>Sample readiness</span>
              <span className="w-9 text-right font-editorial text-2xl leading-none tabular-nums">
                <CountUp value={readiness.score} />
              </span>
              <span className="font-semibold">{readiness.label}</span>
            </p>
            <ProgressBar value={readiness.score} barClassName={readiness.bar} className="md:max-w-52" />
            <p className="min-h-5 text-sm text-[#54514C] md:ml-auto" aria-live="polite">
              {rushNote}
            </p>
          </div>

          {/* 3-column Kitchen board */}
          <div className="p-3 sm:p-6 grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 bg-[#F5EEDC]/70">
            {COLUMNS.map((col) => {
              const columnOrders = filteredOrders.filter((o) => o.status === col.status);
              return (
                <div
                  key={col.status}
                  className="rounded-[8px] border border-[#292827]/15 bg-[#FAF6EC]/85 p-3.5 flex flex-col"
                >
                  <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-[#292827]/12">
                    <span
                      className={cn(
                        'inline-flex items-center rounded-[4px] px-2.5 py-0.5 text-xs font-semibold',
                        col.accent,
                      )}
                    >
                      {col.title}
                    </span>
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#54514C]">
                      {columnOrders.length}
                    </span>
                  </div>

                  <div className="space-y-3 flex-1">
                    {columnOrders.length > 0 ? (
                      columnOrders.map((order) => {
                        const rushIndex = RUSH_ORDERS.findIndex((rush) => rush.id === order.id);
                        const prints = rushIndex >= 0 && order.status === 'todo';
                        return (
                        <motion.div
                          key={order.id}
                          initial={
                            prints && !shouldReduceMotion
                              ? { clipPath: 'inset(0% -4% 100% 0%)' }
                              : false
                          }
                          animate={{ clipPath: 'inset(-5% -4% -10% -4%)' }}
                          layout={shouldReduceMotion ? false : 'position'}
                          layoutId={shouldReduceMotion ? undefined : `preview-${order.id}`}
                          transition={{
                            layout: { type: 'spring', stiffness: 190, damping: 26 },
                            clipPath: {
                              duration: DURATION.print,
                              ease: EASE_PAPER,
                              delay: prints ? printDelay(rushIndex) : 0,
                            },
                          }}
                        >
                          <OrderTicketCard
                            order={order}
                            compact
                            interactive
                            onAdvanceStatus={handleAdvanceStatus}
                            justServed={order.id === servedId}
                          />
                        </motion.div>
                        );
                      })
                    ) : (
                      <div className="rounded-[4px] border border-dashed border-[#292827]/20 py-8 text-center text-xs text-[#66625C]">
                        No orders in {col.title}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
