import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  MessageSquareText,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import type { OrderPriority } from '@/types';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge, type BadgeVariant } from '@/components/shared/Badge';
import { Button } from '@/components/shared/Button';
import { Card } from '@/components/shared/Card';
import { EmptyState } from '@/components/shared/EmptyState';
import { useKitchenStore } from '@/store/useKitchenStore';
import {
  parseConversationToOrders,
  type DecodedOrderSuggestion,
  type DecoderConfidence,
} from '@/utils/messageDecoder';
import { orderFormSchema } from '@/utils/validation';

const EXAMPLE_CONVERSATION = `Guys, TechFest is next Friday.
Rahul, please confirm the auditorium booking by tomorrow.
Meera, finish the registration poster by Wednesday.
The sponsor reel is urgent, someone needs to take that up.`;

const CONFIDENCE_BADGE: Record<DecoderConfidence, { label: string; variant: BadgeVariant }> = {
  high: { label: 'High Confidence', variant: 'herb' },
  medium: { label: 'Medium Confidence', variant: 'mustard' },
  low: { label: 'Low Confidence', variant: 'neutral' },
};

export function DecoderPage() {
  const projects = useKitchenStore((state) => state.projects);
  const crew = useKitchenStore((state) => state.crew);
  const createOrder = useKitchenStore((state) => state.createOrder);

  const [rawText, setRawText] = useState('');
  const [hasAnalysed, setHasAnalysed] = useState(false);
  const [suggestions, setSuggestions] = useState<DecodedOrderSuggestion[]>([]);
  const [createdCount, setCreatedCount] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});

  const defaultProjectId = projects[0]?.id ?? '';

  const handleAnalyse = () => {
    setCreatedCount(null);
    setRowErrors({});
    if (rawText.trim().length < 4) {
      toast.error('Paste a few lines of conversation before analysing.');
      return;
    }

    const parsed = parseConversationToOrders(rawText, crew, projects).map((item) => ({
      ...item,
      projectId: item.projectId ?? (defaultProjectId || null),
    }));

    setSuggestions(parsed);
    setHasAnalysed(true);
    if (parsed.length === 0) {
      toast.info('No clear actionable tasks detected in that text.');
    } else {
      toast.success(`Detected ${parsed.length} draft order${parsed.length === 1 ? '' : 's'} for review.`);
    }
  };

  const handleReset = () => {
    setRawText('');
    setSuggestions([]);
    setHasAnalysed(false);
    setCreatedCount(null);
    setRowErrors({});
  };

  const updateSuggestion = (id: string, patch: Partial<DecodedOrderSuggestion>) => {
    setSuggestions((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const removeSuggestion = (id: string) => {
    setSuggestions((prev) => prev.filter((s) => s.id !== id));
  };

  const selectedSuggestions = suggestions.filter((s) => s.selected);

  const handleApproveAndCreate = () => {
    if (isSubmitting) return;
    if (projects.length === 0) {
      toast.error('Create a project first before adding decoded orders.');
      return;
    }
    if (selectedSuggestions.length === 0) {
      toast.error('Select at least one draft order to create.');
      return;
    }

    setIsSubmitting(true);
    const nextErrors: Record<string, string> = {};
    const validPayloads: Array<{
      suggestionId: string;
      title: string;
      description: string;
      projectId: string;
      assigneeId: string | null;
      priority: OrderPriority;
      dueDate: string | null;
    }> = [];

    for (const s of selectedSuggestions) {
      const check = orderFormSchema.safeParse({
        title: s.title,
        description: s.description,
        projectId: s.projectId ?? '',
        assigneeId: s.assigneeId,
        priority: s.priority,
        dueDate: s.dueDate && s.dueDate.trim() !== '' ? s.dueDate : null,
      });

      if (!check.success) {
        nextErrors[s.id] = check.error.issues[0]?.message ?? 'Invalid order fields.';
      } else {
        validPayloads.push({ suggestionId: s.id, ...check.data });
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setRowErrors(nextErrors);
      setIsSubmitting(false);
      toast.error('Fix highlighted validation errors before creating orders.');
      return;
    }

    let created = 0;
    const createdIds = new Set<string>();
    for (const payload of validPayloads) {
      createOrder({
        title: payload.title,
        description: payload.description,
        projectId: payload.projectId,
        assigneeId: payload.assigneeId,
        priority: payload.priority,
        dueDate: payload.dueDate,
      });
      created += 1;
      createdIds.add(payload.suggestionId);
    }

    setSuggestions((prev) => prev.filter((s) => !createdIds.has(s.id)));
    setCreatedCount(created);
    setRowErrors({});
    setIsSubmitting(false);
    toast.success(`Created ${created} order${created === 1 ? '' : 's'} in the Kitchen.`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Station 05"
        title="Message Decoder"
        description="Paste group-chat messages, review extracted order drafts, and approve what enters the Kitchen."
      />

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Input panel */}
        <Card variant="editorial" className="lg:col-span-5 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-dashed border-[#292827]/20">
            <span className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#292827] font-semibold">
              <MessageSquareText className="h-4 w-4 text-[#C83E32]" aria-hidden="true" />
              Paste Conversation
            </span>
            <button
              type="button"
              onClick={() => {
                setRawText(EXAMPLE_CONVERSATION);
                setHasAnalysed(false);
                setCreatedCount(null);
              }}
              className="text-xs font-semibold text-[#C83E32] hover:underline cursor-pointer"
            >
              Load example
            </button>
          </div>

          <div>
            <label htmlFor="decoder-input" className="sr-only">
              Group chat messages
            </label>
            <textarea
              id="decoder-input"
              rows={8}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Paste WhatsApp, Discord, or Slack messages here..."
              className="w-full rounded-[6px] border border-[#292827]/30 bg-[#F5EEDC] p-3 text-sm text-[#292827] placeholder:text-[#76726C] focus:border-[#C83E32] focus:outline-none leading-relaxed"
            />
            <p className="mt-1.5 text-[11px] text-[#76726C]">
              Deterministic local parser: never invents assignees or deadlines. Every draft requires
              your approval.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleReset}
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            >
              Clear
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={handleAnalyse}
              leftIcon={<Sparkles className="h-4 w-4" />}
            >
              Analyse Messages
            </Button>
          </div>
        </Card>

        {/* Review & Approval panel */}
        <div className="lg:col-span-7 space-y-4">
          {createdCount !== null && (
            <Card variant="surface" className="p-4 border-[#2F6F4E]/40 bg-[#DFEDE4]/60">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-medium text-[#22543A]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Added {createdCount} approved order{createdCount === 1 ? '' : 's'} to To Do.
                  </span>
                </div>
                <Link to="/app/kitchen">
                  <Button
                    variant="secondary"
                    size="sm"
                    rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                  >
                    Open Kitchen
                  </Button>
                </Link>
              </div>
            </Card>
          )}

          {!hasAnalysed ? (
            <EmptyState
              icon={<Sparkles className="h-5 w-5" />}
              title="Ready to decode group chats"
              description="Paste a conversation on the left (or click Load example) and click Analyse Messages to review structured order drafts."
            />
          ) : suggestions.length === 0 ? (
            <EmptyState
              icon={<MessageSquareText className="h-5 w-5" />}
              title="No actionable tasks remaining"
              description="Either no clear tasks were detected in that message, or all extracted drafts have been processed."
            />
          ) : (
            <Card variant="editorial" className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-dashed border-[#292827]/20">
                <div>
                  <h2 className="font-editorial text-xl text-[#292827]">
                    Review Draft Orders ({selectedSuggestions.length}/{suggestions.length} selected)
                  </h2>
                  <p className="text-xs text-[#54514C]">
                    Edit any field before approving. Uncheck suggestions you want to skip.
                  </p>
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={selectedSuggestions.length === 0 || isSubmitting || projects.length === 0}
                  onClick={handleApproveAndCreate}
                >
                  Create selected orders
                </Button>
              </div>

              <div className="space-y-3.5">
                {suggestions.map((item) => {
                  const conf = CONFIDENCE_BADGE[item.confidence];
                  return (
                    <div
                      key={item.id}
                      className={`rounded-[6px] border p-4 space-y-3 transition-colors ${
                        item.selected
                          ? 'border-[#292827] bg-[#F5EEDC]'
                          : 'border-[#292827]/15 bg-[#F5EEDC]/45 opacity-75'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={item.selected}
                            onChange={(e) =>
                              updateSuggestion(item.id, { selected: e.target.checked })
                            }
                            className="h-4 w-4 accent-[#C83E32]"
                          />
                          <Badge variant={conf.variant} mono>
                            {conf.label}
                          </Badge>
                        </label>

                        <button
                          type="button"
                          onClick={() => removeSuggestion(item.id)}
                          aria-label={`Remove draft ${item.title}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] text-[#54514C] hover:bg-[#F7E1DE] hover:text-[#C83E32] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <p className="text-[11px] text-[#54514C] italic">
                        Source: &ldquo;{item.sourceText}&rdquo; — {item.confidenceReason}
                      </p>

                      <div>
                        <label
                          htmlFor={`title-${item.id}`}
                          className="block font-mono text-[10px] uppercase text-[#76726C] mb-1"
                        >
                          Order Title
                        </label>
                        <input
                          id={`title-${item.id}`}
                          type="text"
                          value={item.title}
                          onChange={(e) => updateSuggestion(item.id, { title: e.target.value })}
                          className="w-full rounded-[4px] border border-[#292827]/25 bg-[#FAF6EC] px-2.5 py-1.5 text-sm font-medium text-[#292827] focus:border-[#C83E32] focus:outline-none"
                        />
                      </div>

                      <div className="grid sm:grid-cols-4 gap-2.5">
                        <div>
                          <label
                            htmlFor={`proj-${item.id}`}
                            className="block font-mono text-[10px] uppercase text-[#76726C] mb-1"
                          >
                            Project
                          </label>
                          <select
                            id={`proj-${item.id}`}
                            value={item.projectId ?? ''}
                            onChange={(e) =>
                              updateSuggestion(item.id, { projectId: e.target.value || null })
                            }
                            className="w-full rounded-[4px] border border-[#292827]/25 bg-[#FAF6EC] px-2 py-1.5 text-xs text-[#292827]"
                          >
                            <option value="">Select...</option>
                            {projects.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor={`chef-${item.id}`}
                            className="block font-mono text-[10px] uppercase text-[#76726C] mb-1"
                          >
                            Chef
                          </label>
                          <select
                            id={`chef-${item.id}`}
                            value={item.assigneeId ?? ''}
                            onChange={(e) =>
                              updateSuggestion(item.id, { assigneeId: e.target.value || null })
                            }
                            className="w-full rounded-[4px] border border-[#292827]/25 bg-[#FAF6EC] px-2 py-1.5 text-xs text-[#292827]"
                          >
                            <option value="">Unassigned</option>
                            {crew.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor={`prio-${item.id}`}
                            className="block font-mono text-[10px] uppercase text-[#76726C] mb-1"
                          >
                            Priority
                          </label>
                          <select
                            id={`prio-${item.id}`}
                            value={item.priority}
                            onChange={(e) =>
                              updateSuggestion(item.id, {
                                priority: e.target.value as OrderPriority,
                              })
                            }
                            className="w-full rounded-[4px] border border-[#292827]/25 bg-[#FAF6EC] px-2 py-1.5 text-xs text-[#292827]"
                          >
                            <option value="low">Low</option>
                            <option value="medium">Medium</option>
                            <option value="high">High</option>
                            <option value="urgent">Urgent</option>
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor={`due-${item.id}`}
                            className="block font-mono text-[10px] uppercase text-[#76726C] mb-1"
                          >
                            Deadline
                          </label>
                          <input
                            id={`due-${item.id}`}
                            type="date"
                            value={item.dueDate ?? ''}
                            onChange={(e) =>
                              updateSuggestion(item.id, { dueDate: e.target.value || null })
                            }
                            className="w-full rounded-[4px] border border-[#292827]/25 bg-[#FAF6EC] px-2 py-1.5 text-xs font-mono text-[#292827]"
                          />
                        </div>
                      </div>

                      {rowErrors[item.id] && (
                        <p className="text-xs font-medium text-[#C83E32]">{rowErrors[item.id]}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
