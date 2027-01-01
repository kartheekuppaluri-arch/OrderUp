import { useState, type FormEvent } from 'react';
import { BookOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { OrderPriority, ProjectTemplate } from '@/types';
import { DialogActions, Modal } from '@/components/shared/Modal';
import { Badge } from '@/components/shared/Badge';
import { Button } from '@/components/shared/Button';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { computeTemplateRelativeDate, useKitchenStore } from '@/store/useKitchenStore';
import { useRights } from '@/store/clubContext';
import { addDaysToIsoDate, getTodayIsoDate } from '@/utils/dateUtils';

interface SpecialsModalProps {
  open: boolean;
  onClose: () => void;
}

interface EditableOrderDraft {
  id: string;
  title: string;
  description: string;
  priority: OrderPriority;
  dueDate: string;
}

export function SpecialsModal({ open, onClose }: SpecialsModalProps) {
  const templates = useKitchenStore((state) => state.templates);
  const projects = useKitchenStore((state) => state.projects);
  const rights = useRights();
  const applyTemplate = useKitchenStore((state) => state.applyTemplate);
  const createTemplateFromProject = useKitchenStore((state) => state.createTemplateFromProject);
  const updateTemplate = useKitchenStore((state) => state.updateTemplate);
  const deleteTemplate = useKitchenStore((state) => state.deleteTemplate);

  const [mode, setMode] = useState<'browse' | 'apply' | 'save-from-project' | 'edit'>('browse');
  const [activeTemplate, setActiveTemplate] = useState<ProjectTemplate | null>(null);
  const [deletingTemplate, setDeletingTemplate] = useState<ProjectTemplate | null>(null);

  // Apply form state
  const [projectName, setProjectName] = useState('');
  const [projectDesc, setProjectDesc] = useState('');
  const [startDate, setStartDate] = useState(getTodayIsoDate());
  const [deadline, setDeadline] = useState(addDaysToIsoDate(14));
  const [location, setLocation] = useState('');
  const [isOutdoorEvent, setIsOutdoorEvent] = useState(false);
  const [orderDrafts, setOrderDrafts] = useState<EditableOrderDraft[]>([]);

  // Save-from-project state
  const [sourceProjectId, setSourceProjectId] = useState(projects[0]?.id ?? '');
  const [newTplName, setNewTplName] = useState('');
  const [newTplDesc, setNewTplDesc] = useState('');

  // Edit custom template state
  const [editTplName, setEditTplName] = useState('');
  const [editTplDesc, setEditTplDesc] = useState('');

  const startApply = (tpl: ProjectTemplate) => {
    const today = getTodayIsoDate();
    const maxRel = Math.max(7, ...tpl.orders.map((o) => o.relativeDueDays));
    setActiveTemplate(tpl);
    setProjectName(`${tpl.name} — ${new Date().toLocaleDateString('en-US', { month: 'short' })}`);
    setProjectDesc(tpl.description);
    setStartDate(today);
    setDeadline(addDaysToIsoDate(maxRel));
    setLocation('');
    setIsOutdoorEvent(false);
    setOrderDrafts(
      tpl.orders.map((o) => ({
        id: o.id,
        title: o.title,
        description: o.description,
        priority: o.priority,
        dueDate: computeTemplateRelativeDate(today, o.relativeDueDays),
      })),
    );
    setMode('apply');
  };

  const handleStartDateChange = (nextStart: string) => {
    setStartDate(nextStart);
    if (activeTemplate && nextStart) {
      setOrderDrafts((prev) =>
        prev.map((draft, idx) => {
          const orig = activeTemplate.orders[idx];
          if (!orig) return draft;
          return {
            ...draft,
            dueDate: computeTemplateRelativeDate(nextStart, orig.relativeDueDays),
          };
        }),
      );
    }
  };

  const handleConfirmApply = (event: FormEvent) => {
    event.preventDefault();
    if (!activeTemplate) return;
    if (projectName.trim().length < 2) {
      toast.error('Please enter a project name (at least 2 characters).');
      return;
    }
    if (deadline < startDate) {
      toast.error('Deadline cannot be earlier than start date.');
      return;
    }

    const validOrders = orderDrafts.filter((o) => o.title.trim().length >= 2);
    const created = applyTemplate(activeTemplate.id, {
      projectName,
      description: projectDesc,
      category: activeTemplate.category,
      startDate,
      deadline,
      location,
      isOutdoorEvent,
      orders: validOrders.map((o) => ({
        title: o.title,
        description: o.description,
        priority: o.priority,
        dueDate: o.dueDate || null,
      })),
    });

    if (created) {
      toast.success(
        `Created "${created.name}" with ${validOrders.length} orders from Chef's Specials.`,
      );
      setMode('browse');
      onClose();
    }
  };

  const handleSaveFromProject = (event: FormEvent) => {
    event.preventDefault();
    if (!sourceProjectId) {
      toast.error('Select a source project.');
      return;
    }
    const created = createTemplateFromProject(sourceProjectId, newTplName, newTplDesc);
    if (created) {
      toast.success(`Saved template "${created.name}".`);
      setMode('browse');
    }
  };

  const handleSaveEditTemplate = (event: FormEvent) => {
    event.preventDefault();
    if (!activeTemplate) return;
    if (editTplName.trim().length < 2) {
      toast.error('Template name must be at least 2 characters.');
      return;
    }
    updateTemplate(activeTemplate.id, {
      name: editTplName,
      description: editTplDesc,
    });
    toast.success(`Updated template "${editTplName.trim()}".`);
    setMode('browse');
  };

  return (
    <>
      <Modal
        open={open}
        onClose={() => {
          setMode('browse');
          onClose();
        }}
        title="Chef's Specials"
        subtitle="Reusable project & order templates for recurring club events."
        maxWidthClass="max-w-2xl"
      >
        {mode === 'browse' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-[#54514C]">
                Apply a starter or custom template to spin up a new project and review its orders
                before saving.
                {!rights.organiser && ' An organiser starts new projects.'}
              </p>
              {projects.length > 0 && rights.runsSomething && (
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setSourceProjectId(projects[0]?.id ?? '');
                    setNewTplName('');
                    setNewTplDesc('');
                    setMode('save-from-project');
                  }}
                >
                  Save Project as Special
                </Button>
              )}
            </div>

            <div className="grid gap-3">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="rounded-[6px] border border-[#292827]/25 bg-[#F5EEDC] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <BookOpen className="h-3.5 w-3.5 text-[#C83E32]" aria-hidden="true" />
                      <h3 className="text-sm font-semibold text-[#292827]">{tpl.name}</h3>
                      <Badge variant={tpl.isStarter ? 'neutral' : 'mustard'} mono>
                        {tpl.isStarter ? 'Starter' : 'Custom'}
                      </Badge>
                      <span className="font-mono text-[11px] text-[#66625C]">
                        {tpl.orders.length} orders
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#54514C]">{tpl.description}</p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 max-sm:justify-end">
                    {!tpl.isStarter && rights.runsSomething && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTemplate(tpl);
                            setEditTplName(tpl.name);
                            setEditTplDesc(tpl.description);
                            setMode('edit');
                          }}
                          aria-label={`Edit template ${tpl.name}`}
                          className="tap press inline-flex h-8 w-8 items-center justify-center rounded-[4px] text-[#54514C] hover:bg-[#EAE0C8] cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingTemplate(tpl)}
                          aria-label={`Delete template ${tpl.name}`}
                          className="tap press inline-flex h-8 w-8 items-center justify-center rounded-[4px] text-[#54514C] hover:bg-[#F7E1DE] hover:text-[#C83E32] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </>
                    )}
                    {rights.organiser && (
                      <Button variant="primary" size="sm" onClick={() => startApply(tpl)}>
                        Use Special
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {mode === 'apply' && activeTemplate && (
          <form onSubmit={handleConfirmApply} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="tpl-proj-name"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1"
                >
                  New Project Name <span className="text-[#C83E32]">*</span>
                </label>
                <input
                  id="tpl-proj-name"
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827]"
                />
              </div>
              <div>
                <label
                  htmlFor="tpl-proj-loc"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1"
                >
                  Location (Optional)
                </label>
                <input
                  id="tpl-proj-loc"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Main Auditorium"
                  className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827]"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="tpl-start"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1"
                >
                  Start Date
                </label>
                <input
                  id="tpl-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => handleStartDateChange(e.target.value)}
                  className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm font-mono text-[#292827]"
                />
              </div>
              <div>
                <label
                  htmlFor="tpl-deadline"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1"
                >
                  Event / Deadline Date
                </label>
                <input
                  id="tpl-deadline"
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm font-mono text-[#292827]"
                />
              </div>
            </div>

            <div>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#66625C] mb-2">
                Review &amp; Edit Generated Orders ({orderDrafts.length})
              </p>
              <div className="space-y-2 sm:max-h-56 sm:overflow-y-auto sm:pr-1">
                {orderDrafts.map((draft, idx) => (
                  <div
                    key={draft.id}
                    className="rounded-[5px] border border-[#292827]/20 bg-[#F5EEDC] p-2.5 grid grid-cols-2 sm:grid-cols-12 gap-2 items-center"
                  >
                    <input
                      type="text"
                      aria-label={`Order ${idx + 1} title`}
                      value={draft.title}
                      onChange={(e) =>
                        setOrderDrafts((prev) =>
                          prev.map((d) => (d.id === draft.id ? { ...d, title: e.target.value } : d)),
                        )
                      }
                      className="col-span-2 sm:col-span-6 min-w-0 rounded-[4px] border border-[#292827]/20 bg-[#FAF6EC] px-2 py-1 text-xs font-medium text-[#292827]"
                    />
                    <select
                      aria-label={`Order ${idx + 1} priority`}
                      value={draft.priority}
                      onChange={(e) =>
                        setOrderDrafts((prev) =>
                          prev.map((d) =>
                            d.id === draft.id
                              ? { ...d, priority: e.target.value as OrderPriority }
                              : d,
                          ),
                        )
                      }
                      className="sm:col-span-3 min-w-0 rounded-[4px] border border-[#292827]/20 bg-[#FAF6EC] px-2 py-1 text-xs text-[#292827]"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                    <input
                      type="date"
                      aria-label={`Order ${idx + 1} due date`}
                      value={draft.dueDate}
                      onChange={(e) =>
                        setOrderDrafts((prev) =>
                          prev.map((d) => (d.id === draft.id ? { ...d, dueDate: e.target.value } : d)),
                        )
                      }
                      className="sm:col-span-3 min-w-0 rounded-[4px] border border-[#292827]/20 bg-[#FAF6EC] px-2 py-1 text-xs font-mono text-[#292827]"
                    />
                  </div>
                ))}
              </div>
            </div>

            <DialogActions className="justify-between">
              <Button variant="ghost" size="sm" onClick={() => setMode('browse')}>
                Back
              </Button>
              <Button type="submit" variant="primary" size="sm">
                Create Project &amp; Orders
              </Button>
            </DialogActions>
          </form>
        )}

        {mode === 'save-from-project' && (
          <form onSubmit={handleSaveFromProject} className="space-y-4">
            <div>
              <label
                htmlFor="src-proj"
                className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1"
              >
                Source Project
              </label>
              <select
                id="src-proj"
                value={sourceProjectId}
                onChange={(e) => setSourceProjectId(e.target.value)}
                className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827]"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="new-tpl-name"
                className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1"
              >
                Template Name
              </label>
              <input
                id="new-tpl-name"
                type="text"
                value={newTplName}
                onChange={(e) => setNewTplName(e.target.value)}
                placeholder="e.g. Annual TechFest Playbook"
                className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827]"
              />
            </div>

            <div>
              <label
                htmlFor="new-tpl-desc"
                className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1"
              >
                Description
              </label>
              <textarea
                id="new-tpl-desc"
                rows={2}
                value={newTplDesc}
                onChange={(e) => setNewTplDesc(e.target.value)}
                placeholder="Short summary of when to use this special..."
                className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827]"
              />
            </div>

            <DialogActions className="justify-between">
              <Button variant="ghost" size="sm" onClick={() => setMode('browse')}>
                Back
              </Button>
              <Button type="submit" variant="primary" size="sm">
                Save Template
              </Button>
            </DialogActions>
          </form>
        )}

        {mode === 'edit' && activeTemplate && (
          <form onSubmit={handleSaveEditTemplate} className="space-y-4">
            <div>
              <label
                htmlFor="edit-tpl-name"
                className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1"
              >
                Template Name
              </label>
              <input
                id="edit-tpl-name"
                type="text"
                value={editTplName}
                onChange={(e) => setEditTplName(e.target.value)}
                className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827]"
              />
            </div>
            <div>
              <label
                htmlFor="edit-tpl-desc"
                className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1"
              >
                Description
              </label>
              <textarea
                id="edit-tpl-desc"
                rows={3}
                value={editTplDesc}
                onChange={(e) => setEditTplDesc(e.target.value)}
                className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827]"
              />
            </div>
            <DialogActions className="justify-between">
              <Button variant="ghost" size="sm" onClick={() => setMode('browse')}>
                Back
              </Button>
              <Button type="submit" variant="primary" size="sm">
                Save Changes
              </Button>
            </DialogActions>
          </form>
        )}
      </Modal>

      <ConfirmationDialog
        open={Boolean(deletingTemplate)}
        onClose={() => setDeletingTemplate(null)}
        onConfirm={() => {
          if (!deletingTemplate) return;
          deleteTemplate(deletingTemplate.id);
          toast.success(`Deleted template "${deletingTemplate.name}".`);
        }}
        title="Delete Custom Template?"
        description={
          deletingTemplate
            ? `Are you sure you want to delete "${deletingTemplate.name}"? Existing projects created from it will not be affected.`
            : ''
        }
        confirmLabel="Delete Template"
      />
    </>
  );
}
