import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { RotateCcw } from 'lucide-react';
import { Badge } from '@/components/shared/Badge';
import { Button } from '@/components/shared/Button';
import { OrderTicketCard } from '@/components/shared/OrderTicketCard';
import { INITIAL_PREVIEW_ORDERS } from '@/data/landingDemoData';
import type { DemoOrder, DemoOrderStatus } from '@/types';
import { cn } from '@/utils/cn';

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

export function KitchenPreviewSection() {
  const shouldReduceMotion = useReducedMotion();
  const [orders, setOrders] = useState<DemoOrder[]>(INITIAL_PREVIEW_ORDERS);
  const [selectedProject, setSelectedProject] = useState<string>('All Projects');

  const filteredOrders = useMemo(() => {
    if (selectedProject === 'All Projects') return orders;
    return orders.filter((order) => order.project === selectedProject);
  }, [orders, selectedProject]);

  const [servedId, setServedId] = useState<string | null>(null);

  const handleAdvanceStatus = (orderId: string) => {
    const isServing = orders.find((o) => o.id === orderId)?.status === 'in_progress';
    setServedId(isServing ? orderId : null);
    setOrders((prev) =>
      prev.map((order) =>
        order.id === orderId ? { ...order, status: NEXT_STATUS[order.status] } : order,
      ),
    );
  };

  const handleReset = () => {
    setServedId(null);
    setOrders(INITIAL_PREVIEW_ORDERS);
    setSelectedProject('All Projects');
  };

  return (
    <section id="how-it-works" className="py-16 sm:py-24 border-b border-[#292827]/15">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <Badge variant="tomato" mono className="mb-4">
            02 / Interactive Kitchen Preview
          </Badge>
          <h2 className="font-editorial text-3xl sm:text-4xl lg:text-5xl text-[#292827] leading-[1.06]">
            Bring every order into one kitchen.
          </h2>
          <p className="mt-4 text-base text-[#54514C] leading-[1.6]">
            Every task is an order with a clear owner, priority, and deadline. Filter by club
            project or click an action on any ticket below to move it across the line.
          </p>
        </div>

        {/* Interactive product preview container */}
        <div className="mt-10 rounded-[6px] border-2 border-[#292827] bg-[#FAF6EC] shadow-[6px_6px_0px_#292827] overflow-hidden">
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

            <Button
              variant="ghost"
              size="sm"
              onClick={handleReset}
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            >
              Reset demo
            </Button>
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
                      columnOrders.map((order) => (
                        <motion.div
                          key={order.id}
                          layout={shouldReduceMotion ? false : 'position'}
                          layoutId={shouldReduceMotion ? undefined : `preview-${order.id}`}
                          transition={{ type: 'spring', stiffness: 190, damping: 26 }}
                        >
                          <OrderTicketCard
                            order={order}
                            compact
                            interactive
                            onAdvanceStatus={handleAdvanceStatus}
                            justServed={order.id === servedId}
                          />
                        </motion.div>
                      ))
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
