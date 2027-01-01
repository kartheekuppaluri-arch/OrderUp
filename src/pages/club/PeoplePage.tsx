import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { InviteModal } from '@/components/club/InviteModal';
import { KEY_LABEL, PersonModal, ROLE_LABEL } from '@/components/club/PersonModal';
import { PageHeader } from '@/components/layout/PageHeader';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { Button } from '@/components/shared/Button';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { FIELD_CLASS } from '@/components/shared/fieldStyles';
import {
  decideRequest,
  joinRequests,
  openInvitations,
  revokeInvitation,
  setStatus,
  type Invitation,
  type JoinRequest,
} from '@/data-layer/clubs';
import { messageOf } from '@/data-layer/errors';
import { useClub, useRights, type ClubPerson } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';
import { formatShortDate } from '@/utils/dateUtils';

const HEADING = 'font-editorial text-2xl text-[#292827]';
const LIST = 'mt-3 divide-y divide-dashed divide-[#292827]/25 border-y border-[#292827]/40';
const RANK = { owner: 0, admin: 1, member: 2 } as const;

/** Who is in the club, what each of them may do, and how new people get in. */
export function PeoplePage() {
  const club = useClub()!;
  const { organiser } = useRights();
  const navigate = useNavigate();
  const path = useKitchenPath();
  const projects = useKitchenStore((state) => state.projects);

  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [inviting, setInviting] = useState<{ chef?: ClubPerson } | null>(null);
  const [managing, setManaging] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [matches, setMatches] = useState<Record<string, string>>({});

  const { id: clubId, refresh, readAt } = club;
  const loadDoor = useCallback(async () => {
    if (!organiser) return;
    try {
      const [waiting, open] = await Promise.all([joinRequests(clubId), openInvitations(clubId)]);
      setRequests(waiting);
      setInvitations(open);
      setProblem(null);
    } catch (error) {
      setProblem(messageOf(error));
    }
  }, [organiser, clubId]);
  // Again whenever the club itself was read again, such as after coming back to this tab
  useEffect(() => void loadDoor(), [loadDoor, readAt]);

  /** Does one thing to the club, says how it went, and shows what is true now. */
  const act = async (work: () => Promise<unknown>, done: string) => {
    try {
      await work();
      toast.success(done);
    } catch (error) {
      toast.error(messageOf(error), { duration: 8000 });
    }
    await refresh();
    await loadDoor();
  };

  const accounts = club.people
    .filter((person) => person.hasAccount && (person.status === 'active' || person.status === 'suspended'))
    .sort((a, b) => RANK[a.role] - RANK[b.role] || a.name.localeCompare(b.name));
  const chefs = club.people
    .filter((person) => !person.hasAccount && person.status === 'active')
    .sort((a, b) => a.name.localeCompare(b.name));
  const projectName = (id: string) => projects.find((project) => project.id === id)?.name;
  const person = club.people.find((one) => one.id === managing) ?? null;

  const describe = (one: ClubPerson) =>
    [
      one.status === 'suspended' ? 'Access paused' : ROLE_LABEL[one.role],
      ...one.leads.flatMap((id) => projectName(id) ?? []).map((name) => `Leads ${name}`),
      ...(one.role === 'owner' ? [] : one.keys.map((key) => `${KEY_LABEL[key]} key`)),
    ].join(' · ');

  return (
    <div>
      <PageHeader
        title="People & Access"
        description={
          organiser
            ? 'Let people in, and decide who runs what.'
            : 'Who is in this club, and who to ask for what.'
        }
        actions={
          organiser && (
            <Button leftIcon={<UserPlus className="h-4 w-4" />} onClick={() => setInviting({})}>
              Invite people
            </Button>
          )
        }
      />
      {problem && (
        <p role="alert" className="mb-6 text-sm text-[#B03227]">
          Invitations and requests could not be read. {problem}
        </p>
      )}

      <div className="max-w-3xl space-y-10">
        {requests.length > 0 && (
          <section aria-labelledby="waiting-heading">
            <h2 id="waiting-heading" className={HEADING}>
              At the door ({requests.length})
            </h2>
            <p className="mt-1 text-sm text-[#54514C]">
              They used a group link. Check that you know the address before you let them in.
            </p>
            <ul className={LIST}>
              {requests.map((request) => (
                <li key={request.id} className="space-y-3 py-3.5">
                  <div>
                    <p className="font-semibold break-words">{request.name}</p>
                    <p className="text-xs break-all text-[#54514C]">{request.email}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {chefs.length > 0 && (
                      <label className="min-w-0 flex-1 basis-56">
                        <span className="sr-only">Who is {request.name} in the crew?</span>
                        <select
                          className={FIELD_CLASS}
                          value={matches[request.id] ?? ''}
                          onChange={(event) => setMatches({ ...matches, [request.id]: event.target.value })}
                        >
                          <option value="">New in the crew</option>
                          {chefs.map((chef) => (
                            <option key={chef.id} value={chef.id}>
                              Is already here as {chef.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <Button
                      size="sm"
                      onClick={() =>
                        void act(
                          () => decideRequest(request.id, true, matches[request.id] || undefined),
                          `${request.name} is in.`,
                        )
                      }
                    >
                      Let in
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        void act(() => decideRequest(request.id, false), `Declined ${request.name}.`)
                      }
                    >
                      Decline
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="accounts-heading">
          <h2 id="accounts-heading" className={HEADING}>
            In the club ({accounts.length})
          </h2>
          <ul className={LIST}>
            {accounts.map((one) => (
              <li key={one.id} className="flex min-h-14 items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="font-semibold break-words">
                    {one.name}
                    {one.id === club.me.id && <span className="font-normal text-[#54514C]"> (you)</span>}
                  </p>
                  <p className="text-xs break-words text-[#54514C]">{describe(one)}</p>
                </div>
                {organiser && (one.role !== 'owner' || one.id === club.me.id) && (
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={`Manage ${one.name}`}
                    onClick={() => setManaging(one.id)}
                  >
                    Manage
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>

        {chefs.length > 0 && (
          <section aria-labelledby="chefs-heading">
            <h2 id="chefs-heading" className={HEADING}>
              In the crew without an account ({chefs.length})
            </h2>
            <p className="mt-1 text-sm text-[#54514C]">
              They can be given orders, but cannot open the club themselves.
            </p>
            <ul className={LIST}>
              {chefs.map((chef) => (
                <li key={chef.id} className="flex min-h-14 items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="font-semibold break-words">{chef.name}</p>
                    {chef.title && <p className="text-xs break-words text-[#54514C]">{chef.title}</p>}
                  </div>
                  {organiser && (
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`Invite ${chef.name}`}
                      onClick={() => setInviting({ chef })}
                    >
                      Invite
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {organiser && invitations.length > 0 && (
          <section aria-labelledby="invitations-heading">
            <h2 id="invitations-heading" className={HEADING}>
              Open invitations ({invitations.length})
            </h2>
            <p className="mt-1 text-sm text-[#54514C]">
              A link is shown once, when it is made. Lost one? Cancel it and make another.
            </p>
            <ul className={LIST}>
              {invitations.map((invitation) => {
                const chef = club.people.find((one) => one.id === invitation.member_id)?.name;
                const label =
                  invitation.max_uses > 1
                    ? `Group link, ${invitation.uses} of ${invitation.max_uses} used`
                    : `For ${chef ?? invitation.email ?? (invitation.role === 'admin' ? 'an organiser' : 'one person')}`;
                return (
                  <li key={invitation.id} className="flex min-h-14 items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold break-words">{label}</p>
                      <p className="text-xs text-[#54514C]">
                        Until {formatShortDate(invitation.expires_at.slice(0, 10))}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Cancel invitation: ${label}`}
                      onClick={() => void act(() => revokeInvitation(invitation.id), 'Invitation cancelled.')}
                    >
                      Cancel
                    </Button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <p className="text-sm">
          Somebody is moving on? <Link to={path('/app/handover')} className="tap font-semibold text-[#B03227] underline">Handover</Link> passes on what they look after, one thing at a time.
        </p>

        {club.me.role !== 'owner' && (
          <Button variant="ghost" size="sm" onClick={() => setLeaving(true)}>
            Leave this club
          </Button>
        )}
      </div>

      <InviteModal
        open={inviting !== null}
        chef={inviting?.chef}
        onClose={() => {
          setInviting(null);
          void loadDoor();
        }}
      />
      <PersonModal person={person} act={act} onClose={() => setManaging(null)} />
      <ConfirmationDialog
        open={leaving}
        onClose={() => setLeaving(false)}
        onConfirm={() => {
          setStatus(club.me.id, 'left').then(
            () => navigate('/clubs'),
            (error: unknown) => toast.error(messageOf(error)),
          );
        }}
        title="Leave this club?"
        description="You lose access at once. Your unfinished orders become free for others, and what you finished keeps your name. To come back you need a new invitation."
        confirmLabel="Leave"
      />
    </div>
  );
}
