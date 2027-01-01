import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import type { Project, ProjectStatus } from '@/types';
import { DialogActions, Modal } from '@/components/shared/Modal';
import { ChangedMeanwhile } from '@/components/shared/ChangedMeanwhile';
import { Button } from '@/components/shared/Button';
import { DateNote } from '@/components/shared/DateNote';
import { useKitchenStore } from '@/store/useKitchenStore';
import { changedFields } from '@/utils/changedFields';
import { addDaysToIsoDate, getTodayIsoDate } from '@/utils/dateUtils';
import { projectFormSchema } from '@/utils/validation';

interface ProjectFormModalProps {
  open: boolean;
  onClose: () => void;
  project?: Project | null;
  /** Offered right after creating a project: its venue, calendar and sign-ups. */
  onSetUpEvent?: (projectId: string) => void;
}

const STATUS_OPTIONS: Array<{ value: ProjectStatus; label: string }> = [
  { value: 'planning', label: 'Planning' },
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
  { value: 'archived', label: 'Archived' },
];

export function ProjectFormModal({ open, onClose, project, onSetUpEvent }: ProjectFormModalProps) {
  const projects = useKitchenStore((state) => state.projects);
  const createProject = useKitchenStore((state) => state.createProject);
  const updateProject = useKitchenStore((state) => state.updateProject);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Club Event');
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [startDate, setStartDate] = useState(getTodayIsoDate());
  const [deadline, setDeadline] = useState(addDaysToIsoDate(14));
  const [location, setLocation] = useState('');
  const [isOutdoorEvent, setIsOutdoorEvent] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    if (project) {
      setName(project.name);
      setDescription(project.description);
      setCategory(project.category);
      setStatus(project.status);
      setStartDate(project.startDate);
      setDeadline(project.deadline);
      setLocation(project.location ?? '');
      setIsOutdoorEvent(project.isOutdoorEvent);
    } else {
      setName('');
      setDescription('');
      setCategory('Club Event');
      setStatus('active');
      setStartDate(getTodayIsoDate());
      setDeadline(addDaysToIsoDate(14));
      setLocation('');
      setIsOutdoorEvent(false);
    }
    setErrors({});
  }, [open, project]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = projectFormSchema.safeParse({
      name,
      description,
      category,
      status,
      startDate,
      deadline,
      location: location.trim() || undefined,
      isOutdoorEvent,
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

    if (project) {
      updateProject(project.id, changedFields(project, parsed.data));
      toast.success(`Updated project "${parsed.data.name}".`);
    } else {
      const created = createProject(parsed.data);
      toast.success(`Created project "${parsed.data.name}".`, {
        action: onSetUpEvent && {
          label: 'Add venue and sign-up',
          onClick: () => onSetUpEvent(created.id),
        },
      });
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={project ? 'Edit Project' : 'New Project'}
      subtitle="Projects group orders around a club event, workshop, or initiative."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <ChangedMeanwhile
          before={project}
          now={projects.find((p) => p.id === project?.id)}
          labels={{
            name: 'name',
            description: 'description',
            category: 'category',
            status: 'status',
            startDate: 'start date',
            deadline: 'deadline',
            location: 'location',
            isOutdoorEvent: 'outdoor setting',
          }}
        />
        <div>
          <label htmlFor="project-name" className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1">
            Project Name <span className="text-[#C83E32]">*</span>
          </label>
          <input
            id="project-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. TechFest '26"
            className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827] focus:border-[#C83E32]"
          />
          {errors.name && <p role="alert" className="mt-1 text-xs font-medium text-[#B03227]">{errors.name}</p>}
        </div>

        <div className="grid sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="project-category" className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1">
              Category <span className="text-[#C83E32]">*</span>
            </label>
            <input
              id="project-category"
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="e.g. Hackathon, Workshop"
              className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827] focus:border-[#C83E32]"
            />
            {errors.category && <p role="alert" className="mt-1 text-xs font-medium text-[#B03227]">{errors.category}</p>}
          </div>

          <div>
            <label htmlFor="project-status" className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1">
              Status
            </label>
            <select
              id="project-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as ProjectStatus)}
              className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827] focus:border-[#C83E32]"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="project-description" className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1">
            Description <span className="text-[#C83E32]">*</span>
          </label>
          <textarea
            id="project-description"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is this project preparing?"
            className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827] focus:border-[#C83E32]"
          />
          {errors.description && <p role="alert" className="mt-1 text-xs font-medium text-[#B03227]">{errors.description}</p>}
        </div>

        <div className="grid sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="project-start" className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1">
              Start Date
            </label>
            <input
              id="project-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm font-mono text-[#292827] focus:border-[#C83E32]"
            />
            {errors.startDate && <p role="alert" className="mt-1 text-xs font-medium text-[#B03227]">{errors.startDate}</p>}
          </div>

          <div>
            <label htmlFor="project-deadline" className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1">
              Event / Deadline Date
            </label>
            <input
              id="project-deadline"
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm font-mono text-[#292827] focus:border-[#C83E32]"
            />
            {errors.deadline && <p role="alert" className="mt-1 text-xs font-medium text-[#B03227]">{errors.deadline}</p>}
            <DateNote date={deadline} />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3.5 items-center">
          <div>
            <label htmlFor="project-location" className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1">
              Location (Optional)
            </label>
            <input
              id="project-location"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Main Auditorium"
              className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827] focus:border-[#C83E32]"
            />
            {errors.location && <p role="alert" className="mt-1 text-xs font-medium text-[#B03227]">{errors.location}</p>}
            {project?.venue && (
              <p className="mt-1.5 text-xs break-words text-[#54514C]">
                Pinned on the map: {project.venue.name}. Change the pin in Event details.
              </p>
            )}
          </div>

          <label className="flex items-center gap-2.5 pt-4 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isOutdoorEvent}
              onChange={(e) => setIsOutdoorEvent(e.target.checked)}
              className="h-4 w-4 accent-[#C83E32] rounded"
            />
            <span className="text-sm text-[#292827]">Outdoor event</span>
          </label>
        </div>

        <DialogActions>
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm">
            {project ? 'Save Changes' : 'Create Project'}
          </Button>
        </DialogActions>
      </form>
    </Modal>
  );
}
