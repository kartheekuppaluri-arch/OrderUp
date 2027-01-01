import { useState, type FormEvent } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { ERROR_CLASS, FIELD_CLASS, LABEL_CLASS } from '@/components/shared/fieldStyles';
import { DialogActions, Modal } from '@/components/shared/Modal';
import { createInvitation } from '@/data-layer/clubs';
import { messageOf } from '@/data-layer/errors';
import { useClub, type ClubPerson, type ClubRole } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';

interface InviteModalProps {
  open: boolean;
  /** A name already in the crew, whose orders the newcomer takes over. */
  chef?: ClubPerson;
  onClose: () => void;
}

export function InviteModal({ open, chef, onClose }: InviteModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={chef ? `Invite ${chef.name}` : 'Invite people'}
      subtitle="Makes a link. You send it yourself, so they know it is from you."
    >
      <InviteForm key={`${open}-${chef?.id}`} chef={chef} onClose={onClose} />
    </Modal>
  );
}

function InviteForm({ chef, onClose }: Omit<InviteModalProps, 'open'>) {
  const club = useClub()!;
  const clubName = useKitchenStore((state) => state.workspace.name);
  const [kind, setKind] = useState<'one' | 'group'>('one');
  const [role, setRole] = useState<ClubRole>('member');
  const [email, setEmail] = useState('');
  const [people, setPeople] = useState('30');
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const count = Number(people);
    if (kind === 'group' && !(Number.isInteger(count) && count >= 2 && count <= 200)) {
      setProblem('A group link is for 2 to 200 people.');
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      const { token } = await createInvitation(
        club.id,
        kind === 'group' ? { people: count } : { role, email: email.trim(), memberId: chef?.id },
      );
      setLink(`${window.location.origin}/join/${token}`);
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  if (link) {
    const message = `Join ${clubName} on ORDER UP: ${link}`;
    return (
      <div className="space-y-4">
        <div>
          <label htmlFor="invite-link" className={LABEL_CLASS}>
            Invitation link
          </label>
          <input
            id="invite-link"
            readOnly
            value={link}
            onFocus={(event) => event.target.select()}
            className={`${FIELD_CLASS} font-mono text-xs`}
          />
          <p className="mt-1.5 text-xs text-[#54514C]">
            {kind === 'group'
              ? 'Lasts 7 days. Each person waits at the door until an organiser lets them in.'
              : 'Works once, for 7 days. Whoever opens it gets in, so send it only to them.'}{' '}
            It is not shown again.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            onClick={() => {
              navigator.clipboard.writeText(link).then(
                () => setCopied(true),
                () => setProblem('This browser did not allow copying. Select the link and copy it.'),
              );
            }}
          >
            {copied ? 'Copied' : 'Copy link'}
          </Button>
          <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
            <Button variant="outline" size="sm" tabIndex={-1}>
              WhatsApp
            </Button>
          </a>
          <a
            href={`mailto:${encodeURIComponent(email.trim())}?subject=${encodeURIComponent(`Join ${clubName}`)}&body=${encodeURIComponent(message)}`}
          >
            <Button variant="outline" size="sm" tabIndex={-1}>
              Email
            </Button>
          </a>
        </div>
        {problem && <p role="alert" className={ERROR_CLASS}>{problem}</p>}
        <DialogActions>
          <Button variant="outline" size="sm" onClick={onClose}>
            Done
          </Button>
        </DialogActions>
      </div>
    );
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4" noValidate>
      {!chef && (
        <fieldset>
          <legend className={LABEL_CLASS}>Who is it for?</legend>
          {(
            [
              ['one', 'One person', 'They are in as soon as they open it'],
              ['group', 'A group chat', 'You let each of them in, one by one'],
            ] as const
          ).map(([value, label, hint]) => (
            <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
              <input
                type="radio"
                name="invite-kind"
                className="h-4 w-4 shrink-0 accent-[#C83E32]"
                checked={kind === value}
                onChange={() => setKind(value)}
              />
              <span>
                <span className="font-medium">{label}</span>
                <span className="block text-xs text-[#54514C]">{hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      {chef && (
        <p className="text-sm text-[#54514C]">
          Whoever joins with this link becomes {chef.name} here, with the orders already under that name.
        </p>
      )}

      {kind === 'one' ? (
        <>
          <div>
            <label htmlFor="invite-email" className={LABEL_CLASS}>
              Only for this email address (optional)
            </label>
            <input
              id="invite-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@college.edu"
              className={FIELD_CLASS}
            />
            <p className="mt-1 text-xs text-[#54514C]">
              Then the link is useless to anyone else, even if it is passed on. No email is sent for you.
            </p>
          </div>
          {club.me.role === 'owner' && (
            <div>
              <label htmlFor="invite-role" className={LABEL_CLASS}>
                They join as
              </label>
              <select
                id="invite-role"
                value={role}
                onChange={(event) => setRole(event.target.value as ClubRole)}
                className={FIELD_CLASS}
              >
                <option value="member">Member</option>
                <option value="admin">Organiser</option>
              </select>
            </div>
          )}
        </>
      ) : (
        <div>
          <label htmlFor="invite-people" className={LABEL_CLASS}>
            How many people at most?
          </label>
          <input
            id="invite-people"
            type="number"
            min={2}
            max={200}
            value={people}
            onChange={(event) => setPeople(event.target.value)}
            className={FIELD_CLASS}
          />
        </div>
      )}
      {problem && <p role="alert" className={ERROR_CLASS}>{problem}</p>}
      <DialogActions>
        <Button variant="outline" size="sm" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" size="sm" loading={busy}>
          Make the link
        </Button>
      </DialogActions>
    </form>
  );
}
