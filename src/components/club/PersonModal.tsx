import { useState } from 'react';
import { Button } from '@/components/shared/Button';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { Modal } from '@/components/shared/Modal';
import { addLead, giveKey, handOver, removeLead, setRole, setStatus, takeKey } from '@/data-layer/clubs';
import { useRetained } from '@/hooks/useRetained';
import { useClub, type ClubKey, type ClubPerson, type ClubRole } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';

export const ROLE_LABEL: Record<ClubRole, string> = {
  owner: 'Owner',
  admin: 'Organiser',
  member: 'Member',
};
export const KEY_LABEL: Record<ClubKey, string> = {
  till: 'Till',
  sponsors: 'Sponsors',
  guest_list: 'Guest List',
};
const KEY_OPENS: Record<ClubKey, string> = {
  till: 'Money: budgets and expenses',
  sponsors: 'Sponsor contacts and amounts',
  guest_list: 'Names and details of guests',
};

interface PersonModalProps {
  person: ClubPerson | null;
  act: (work: () => Promise<unknown>, done: string) => Promise<void>;
  onClose: () => void;
}

const TITLE = 'text-sm font-semibold text-[#292827]';
const ROW = 'flex min-h-11 cursor-pointer items-center gap-3 text-sm';
const BOX = 'h-4 w-4 shrink-0 accent-[#C83E32]';

/** What one person may do. The database decides; this only offers what it will accept. */
export function PersonModal({ person: current, act, onClose }: PersonModalProps) {
  const club = useClub()!;
  const person = useRetained(current);
  const projects = useKitchenStore((state) => state.projects);
  /** What is on its way, by box. Shown as already done, and not sent twice. */
  const [underWay, setUnderWay] = useState<string[]>([]);
  const [asking, setAsking] = useState<'remove' | 'hand-over' | null>(null);
  if (!person) return null;

  const iAmOwner = club.me.role === 'owner';
  const isMe = person.id === club.me.id;
  const active = person.status === 'active';
  const mayRemove = !isMe && person.role !== 'owner' && (iAmOwner || person.role === 'member');

  const run = async (box: string, work: () => Promise<unknown>, done: string) => {
    if (underWay.includes(box)) return;
    setUnderWay((boxes) => [...boxes, box]);
    await act(work, done);
    setUnderWay((boxes) => boxes.filter((one) => one !== box));
  };
  const shown = (box: string, now: boolean) => (underWay.includes(box) ? !now : now);
  const busy = underWay.length > 0;

  return (
    <>
      <Modal open={current !== null} onClose={onClose} title={person.name} subtitle={ROLE_LABEL[person.role]}>
        <div className="space-y-6" aria-busy={busy}>
          {active && person.role !== 'owner' && iAmOwner && (
            <fieldset>
              <legend className={TITLE}>Role</legend>
              {(['member', 'admin'] as const).map((role) => (
                <label key={role} className={ROW}>
                  <input
                    type="radio"
                    name="person-role"
                    className={BOX}
                    checked={shown('role', person.role === role)}
                    onChange={() =>
                      void run('role', () => setRole(person.id, role), `${person.name} is now ${role === 'admin' ? 'an organiser' : 'a member'}.`)
                    }
                  />
                  <span>
                    <span className="font-medium">{ROLE_LABEL[role]}</span>
                    <span className="block text-xs text-[#54514C]">
                      {role === 'admin'
                        ? 'Runs every project, invites and removes members'
                        : 'Takes orders, and runs the events they lead'}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}

          {active && person.role === 'member' && projects.length > 0 && (
            <fieldset>
              <legend className={TITLE}>Leads these events</legend>
              <p className="text-xs text-[#54514C]">
                A lead hands out orders and sets dates in that event only.
              </p>
              <div className="mt-1 max-h-52 overflow-y-auto">
                {projects.map((project) => {
                  const leads = person.leads.includes(project.id);
                  return (
                    <label key={project.id} className={ROW}>
                      <input
                        type="checkbox"
                        className={BOX}
                        checked={shown(project.id, leads)}
                        onChange={() =>
                          void run(
                            project.id,
                            () =>
                              leads
                                ? removeLead(person.id, project.id)
                                : addLead(club.id, person.id, project.id),
                            `${person.name} ${leads ? 'no longer leads' : 'now leads'} ${project.name}.`,
                          )
                        }
                      />
                      <span className="min-w-0 break-words">{project.name}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}

          {active && iAmOwner && (
            <fieldset disabled={person.role === 'owner'}>
              <legend className={TITLE}>Keys</legend>
              <p className="text-xs text-[#54514C]">
                {person.role === 'owner'
                  ? 'The owner holds every key.'
                  : 'For what not every member should see. ORDER UP keeps none of this yet, so for now a key only says who will hold it.'}
              </p>
              {(Object.keys(KEY_LABEL) as ClubKey[]).map((key) => {
                const holds = person.keys.includes(key);
                return (
                  <label key={key} className={ROW}>
                    <input
                      type="checkbox"
                      className={BOX}
                      checked={person.role === 'owner' || shown(key, holds)}
                      onChange={() =>
                        void run(
                          key,
                          () => (holds ? takeKey(person.id, key) : giveKey(club.id, person.id, key)),
                          `${person.name} ${holds ? 'gave back' : 'now holds'} the ${KEY_LABEL[key]} key.`,
                        )
                      }
                    />
                    <span>
                      <span className="font-medium">{KEY_LABEL[key]}</span>
                      <span className="block text-xs text-[#54514C]">{KEY_OPENS[key]}</span>
                    </span>
                  </label>
                );
              })}
            </fieldset>
          )}

          {isMe && person.role === 'owner' && (
            <p className="text-sm text-[#54514C]">
              To leave the club, first hand it over: open the person who should run it and choose Hand over
              the club.
            </p>
          )}

          {!isMe && (
            <div className="flex flex-wrap gap-2 border-t border-dashed border-[#292827]/25 pt-4">
              {mayRemove && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void run(
                        'access',
                        () => setStatus(person.id, active ? 'suspended' : 'active'),
                        active ? `${person.name} cannot get in for now.` : `${person.name} is back.`,
                      )
                    }
                  >
                    {active ? 'Pause access' : 'Restore access'}
                  </Button>
                  <Button variant="destructive" size="sm" disabled={busy} onClick={() => setAsking('remove')}>
                    Remove from club
                  </Button>
                </>
              )}
              {iAmOwner && active && (
                <Button variant="ghost" size="sm" disabled={busy} onClick={() => setAsking('hand-over')}>
                  Hand over the club
                </Button>
              )}
            </div>
          )}
        </div>
      </Modal>
      <ConfirmationDialog
        open={asking === 'remove'}
        onClose={() => setAsking(null)}
        onConfirm={() => {
          onClose();
          void act(() => setStatus(person.id, 'left'), `${person.name} was removed.`);
        }}
        title={`Remove ${person.name}?`}
        description="They lose access at once. Their unfinished orders become free, and finished work keeps their name."
        confirmLabel="Remove"
      />
      <ConfirmationDialog
        open={asking === 'hand-over'}
        onClose={() => setAsking(null)}
        onConfirm={() => {
          onClose();
          void act(() => handOver(club.id, person.id), `${person.name} now owns the club.`);
        }}
        title={`Make ${person.name} the owner?`}
        description="You become an organiser and lose the owner's keys. Only the new owner can give the club back."
        confirmLabel="Hand over"
      />
    </>
  );
}
