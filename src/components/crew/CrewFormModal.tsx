import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import type { CrewMember } from '@/types';
import { DialogActions, Modal } from '@/components/shared/Modal';
import { ChangedMeanwhile } from '@/components/shared/ChangedMeanwhile';
import { Button } from '@/components/shared/Button';
import { useKitchenStore } from '@/store/useKitchenStore';
import { useRights } from '@/store/clubContext';
import { changedFields } from '@/utils/changedFields';
import { crewFormSchema } from '@/utils/validation';

interface CrewFormModalProps {
  open: boolean;
  onClose: () => void;
  member?: CrewMember | null;
}

export function CrewFormModal({ open, onClose, member }: CrewFormModalProps) {
  const createCrewMember = useKitchenStore((state) => state.createCrewMember);
  const updateCrewMember = useKitchenStore((state) => state.updateCrewMember);

  const crew = useKitchenStore((state) => state.crew);
  // In a club, people look after their own profile, but their title is given by an organiser
  const { organiser } = useRights();

  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    if (member) {
      setName(member.name);
      setRole(member.role);
      setSpecialty(member.specialty);
      setSkillsText(member.skills.join(', '));
      setDescription(member.description);
    } else {
      setName('');
      setRole('');
      setSpecialty('');
      setSkillsText('');
      setDescription('');
    }
    setErrors({});
  }, [open, member]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const skills = skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const parsed = crewFormSchema.safeParse({
      name,
      role,
      specialty,
      skills,
      description,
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

    if (member) {
      updateCrewMember(member.id, changedFields(member, parsed.data));
      toast.success(`Updated ${parsed.data.name}.`);
    } else {
      createCrewMember(parsed.data);
      toast.success(`Added ${parsed.data.name} to the crew.`);
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={member ? `Edit ${member.name}` : 'Add Crew Member'}
      subtitle="Chefs can be assigned orders across any project in the workspace."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <ChangedMeanwhile
          before={member}
          now={crew.find((c) => c.id === member?.id)}
          labels={{ name: 'name', role: 'role', specialty: 'specialty', skills: 'skills', description: 'bio' }}
        />
        <div className="grid sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="crew-name"
              className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1"
            >
              Full Name <span className="text-[#C83E32]">*</span>
            </label>
            <input
              id="crew-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Siddharth Verma"
              className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827] focus:border-[#C83E32]"
            />
            {errors.name && <p role="alert" className="mt-1 text-xs font-medium text-[#B03227]">{errors.name}</p>}
          </div>

          <div>
            <label
              htmlFor="crew-role"
              className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1"
            >
              Role <span className="text-[#C83E32]">*</span>
            </label>
            <input
              id="crew-role"
              type="text"
              value={role}
              disabled={!organiser}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g. Events Coordinator"
              className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827] focus:border-[#C83E32]"
            />
            {errors.role && <p role="alert" className="mt-1 text-xs font-medium text-[#B03227]">{errors.role}</p>}
          </div>
        </div>

        <div>
          <label
            htmlFor="crew-specialty"
            className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1"
          >
            Specialty <span className="text-[#C83E32]">*</span>
          </label>
          <input
            id="crew-specialty"
            type="text"
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value)}
            placeholder="e.g. Stage Production & AV"
            className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827] focus:border-[#C83E32]"
          />
          {errors.specialty && <p role="alert" className="mt-1 text-xs font-medium text-[#B03227]">{errors.specialty}</p>}
        </div>

        <div>
          <label
            htmlFor="crew-skills"
            className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1"
          >
            Skills (comma-separated) <span className="text-[#C83E32]">*</span>
          </label>
          <input
            id="crew-skills"
            type="text"
            value={skillsText}
            onChange={(e) => setSkillsText(e.target.value)}
            placeholder="e.g. Logistics, AV, Auditorium, Vendors"
            className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827] focus:border-[#C83E32]"
          />
          {errors.skills && <p role="alert" className="mt-1 text-xs font-medium text-[#B03227]">{errors.skills}</p>}
        </div>

        <div>
          <label
            htmlFor="crew-description"
            className="block text-xs font-semibold uppercase tracking-wider text-[#292827] mb-1"
          >
            Short Bio
          </label>
          <textarea
            id="crew-description"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What does this chef usually handle?"
            className="w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827] focus:border-[#C83E32]"
          />
        </div>

        <DialogActions>
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm">
            {member ? 'Save Changes' : 'Add Chef'}
          </Button>
        </DialogActions>
      </form>
    </Modal>
  );
}
