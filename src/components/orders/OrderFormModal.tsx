import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Sparkles, Check } from 'lucide-react';
import { toast } from 'sonner';
import type { Order, OrderPriority } from '@/types';
import { DialogActions, Modal } from '@/components/shared/Modal';
import { ChangedMeanwhile } from '@/components/shared/ChangedMeanwhile';
import { Button } from '@/components/shared/Button';
import { DateNote } from '@/components/shared/DateNote';
import { CrewWorkloadBar } from '@/components/shared/CrewWorkloadBar';
import { useKitchenStore } from '@/store/useKitchenStore';
import { useRights } from '@/store/clubContext';
import { changedFields } from '@/utils/changedFields';
import { recommendChefsForOrder } from '@/utils/smartAssignment';
import { orderFormSchema } from '@/utils/validation';

interface OrderFormModalProps {
  open: boolean;
  onClose: () => void;
  order?: Order | null;
  defaultProjectId?: string;
}

const PRIORITY_OPTIONS: Array<{ value: OrderPriority; label: string }> = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
];

export function OrderFormModal({
  open,
  onClose,
  order,
  defaultProjectId,
}: OrderFormModalProps) {
  const projects = useKitchenStore((state) => state.projects);
  const crew = useKitchenStore((state) => state.crew);
  const orders = useKitchenStore((state) => state.orders);
  const createOrder = useKitchenStore((state) => state.createOrder);
  const updateOrder = useKitchenStore((state) => state.updateOrder);

  const rights = useRights();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState('');
  const [assigneeId, setAssigneeId] = useState<string>('');
  const [priority, setPriority] = useState<OrderPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [showRecommendations, setShowRecommendations] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Filled in once per opening. A change made elsewhere meanwhile must not wipe what is being typed.
  const filledFor = useRef<string | null>(null);
  useEffect(() => {
    const opening = open ? (order?.id ?? 'new') : null;
    if (filledFor.current === opening) return;
    filledFor.current = opening;
    if (!open) return;
    if (order) {
      setTitle(order.title);
      setDescription(order.description);
      setProjectId(order.projectId);
      setAssigneeId(order.assigneeId ?? '');
      setPriority(order.priority);
      setDueDate(order.dueDate ?? '');
    } else {
      const fallbackProject =
        defaultProjectId && defaultProjectId !== 'all'
          ? defaultProjectId
          : projects[0]?.id ?? '';
      setTitle('');
      setDescription('');
      setProjectId(fallbackProject);
      setAssigneeId('');
      setPriority('medium');
      setDueDate('');
    }
    setShowRecommendations(false);
    setErrors({});
  }, [open, order, defaultProjectId, projects]);

  const recommendations = useMemo(() => {
    if (!showRecommendations) return [];
    return recommendChefsForOrder(
      {
        title,
        description,
        priority,
        dueDate: dueDate.trim() || null,
      },
      crew,
      orders,
    ).slice(0, 3);
  }, [showRecommendations, title, description, priority, dueDate, crew, orders]);

  // In a club, handing work to others and planning dates belongs to whoever runs the event
  const runs = rights.runs(projectId);
  const plans = !order || rights.plan(order);
  const choosable = runs
    ? crew
    : crew.filter((c) => c.id === rights.me || c.id === order?.assigneeId);
  const keepsAssignee = !runs && Boolean(order?.assigneeId) && order?.assigneeId !== rights.me;
  const homes = order && !rights.organiser ? projects.filter((p) => p.id === order.projectId) : projects;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = orderFormSchema.safeParse({
      title,
      description,
      projectId,
      assigneeId: assigneeId === '' ? null : assigneeId,
      priority,
      dueDate: dueDate.trim() === '' ? null : dueDate,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      return;
    }

    try {
      if (order) {
        updateOrder(order.id, changedFields(order, parsed.data));
        toast.success(`Updated ${order.ticketNumber}.`);
      } else {
        const created = createOrder(parsed.data);
        toast.success(`Created ${created.ticketNumber}: ${created.title}`);
      }
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save order.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={order ? `Edit ${order.ticketNumber}` : 'New Order'}
      subtitle="Every order belongs to a project and enters the Kitchen in To Do."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <ChangedMeanwhile
          before={order}
          now={orders.find((o) => o.id === order?.id)}
          labels={{
            title: 'title',
            description: 'notes',
            projectId: 'project',
            assigneeId: 'chef',
            priority: 'priority',
            dueDate: 'deadline',
          }}
        />
        <div>
          <label
            htmlFor="order-title"
            className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1"
          >
            Order Title <span className="text-[#C83E32]">*</span>
          </label>
          <input
            id="order-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Confirm auditorium booking"
            className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827] focus:border-[#C83E32]"
          />
          {errors.title && <p role="alert" className="mt-1 text-xs font-medium text-[#B03227]">{errors.title}</p>}
        </div>

        <div>
          <label
            htmlFor="order-description"
            className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1"
          >
            Notes / Instructions
          </label>
          <textarea
            id="order-description"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Add context, links, or handoff notes..."
            className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827] focus:border-[#C83E32]"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="order-project"
              className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1"
            >
              Project <span className="text-[#C83E32]">*</span>
            </label>
            <select
              id="order-project"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827] focus:border-[#C83E32]"
            >
              <option value="">Select a project...</option>
              {homes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            {errors.projectId && (
              <p role="alert" className="mt-1 text-xs font-medium text-[#B03227]">{errors.projectId}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="order-priority"
              className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1"
            >
              Priority
            </label>
            <select
              id="order-priority"
              value={priority}
              disabled={!plans}
              onChange={(e) => setPriority(e.target.value as OrderPriority)}
              className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827] focus:border-[#C83E32]"
            >
              {PRIORITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3.5">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="order-assignee"
                className="block text-xs font-semibold uppercase tracking-wider text-[#292827]"
              >
                Assigned Chef
              </label>
              {runs && (
              <button
                type="button"
                onClick={() => setShowRecommendations((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#B03227] hover:underline cursor-pointer max-lg:min-h-11"
              >
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                {showRecommendations ? 'Hide suggestions' : 'Recommend Chef'}
              </button>
              )}
            </div>
            <select
              id="order-assignee"
              value={assigneeId}
              disabled={keepsAssignee}
              onChange={(e) => setAssigneeId(e.target.value)}
              className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827] focus:border-[#C83E32]"
            >
              <option value="">Unassigned</option>
              {choosable.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.role})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="order-due"
              className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1"
            >
              Deadline (Optional)
            </label>
            <input
              id="order-due"
              type="date"
              value={dueDate}
              disabled={!plans}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm font-mono text-[#292827] focus:border-[#C83E32]"
            />
            {errors.dueDate && <p role="alert" className="mt-1 text-xs font-medium text-[#B03227]">{errors.dueDate}</p>}
            <DateNote date={dueDate || null} />
          </div>
        </div>

        {(!runs || !plans) && (
          <p className="text-xs text-[#54514C]">
            You can take this order yourself. The event lead or an organiser hands orders to others
            {plans ? '.' : ' and decides the deadline and priority.'}
          </p>
        )}

        {/* Smart Assignment Recommendation Panel */}
        {showRecommendations && runs && (
          <div className="rounded-[6px] border border-[#292827]/25 bg-[#F5EEDC] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#292827]">
                Smart Chef Recommendations
              </span>
              <span className="font-mono text-[10px] text-[#66625C]">
                Suggestions • You decide
              </span>
            </div>

            {recommendations.length === 0 ? (
              <p className="text-xs text-[#54514C]">
                No available crew members right now (either none added or all are marked unavailable). You can leave this order unassigned.
              </p>
            ) : (
              <div className="space-y-2">
                {recommendations.map((rec, index) => {
                  const isSelected = assigneeId === rec.member.id;
                  return (
                    <div
                      key={rec.member.id}
                      className="rounded-[5px] border border-[#292827]/18 bg-[#FAF6EC] p-2.5 flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-semibold text-[#292827]">
                            {index === 0 ? '★ ' : ''}
                            {rec.member.name}
                          </span>
                          <span className="ml-1.5 text-[11px] text-[#66625C]">
                            {rec.member.role}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAssigneeId(rec.member.id)}
                          className={`tap press inline-flex items-center justify-center gap-1 rounded-[4px] px-2.5 py-1 text-[11px] font-semibold border cursor-pointer ${
                            isSelected
                              ? 'bg-[#292827] text-[#F5EEDC] border-[#292827]'
                              : 'bg-[#EAE0C8] text-[#292827] border-[#292827]/25 hover:bg-[#C83E32] hover:text-[#F5EEDC]'
                          }`}
                        >
                          {isSelected && <Check className="h-3 w-3" aria-hidden="true" />}
                          {isSelected ? 'Selected' : 'Assign'}
                        </button>
                      </div>

                      <p className="text-[11px] text-[#54514C]">{rec.reasons[0]}</p>

                      <CrewWorkloadBar
                        activeCount={rec.workload.activeCount}
                        status={rec.workload.status}
                        compact
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <DialogActions>
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={projects.length === 0}>
            {order ? 'Save Changes' : 'Create Order'}
          </Button>
        </DialogActions>
      </form>
    </Modal>
  );
}
