import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Door, DoorWaiting, Problem } from '@/components/club/Door';
import { Button } from '@/components/shared/Button';
import { FIELD_CLASS, LABEL_CLASS } from '@/components/shared/fieldStyles';
import { signOut } from '@/data-layer/account';
import { acceptInvitation, peekInvitation, type InvitationPeek } from '@/data-layer/clubs';
import { messageOf } from '@/data-layer/errors';
import { useAccount } from './useAccount';

const CLOSED: Record<string, string> = {
  used: 'This invitation has already been used. Ask an organiser for a new one.',
  expired: 'This invitation has expired. Ask an organiser for a new one.',
  revoked: 'This invitation was cancelled. Ask an organiser if you should still join.',
  unknown: 'This link is not an invitation. Check that you copied all of it.',
};

export function JoinPage({ token }: { token: string }) {
  const account = useAccount();
  const navigate = useNavigate();
  const [invitation, setInvitation] = useState<InvitationPeek | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let wanted = true;
    peekInvitation(token).then(
      (found) => wanted && setInvitation(found),
      (error: unknown) => wanted && setProblem(messageOf(error)),
    );
    return () => {
      wanted = false;
    };
  }, [token]);

  if (!invitation && problem) {
    return (
      <Door title="The invitation did not open">
        <div className="space-y-4">
          <Problem>{problem}</Problem>
          <Button variant="outline" onClick={() => window.location.reload()}>
            Try again
          </Button>
        </div>
      </Door>
    );
  }
  if (!invitation || account === undefined) return <DoorWaiting>Opening the invitation</DoorWaiting>;
  if (waiting) {
    return (
      <Door
        title="Your request is in"
        lead={`An organiser of ${invitation.club} has to let you in. You will find the club in your list once they do.`}
      >
        <Link to="/clubs" className="text-sm font-semibold text-[#B03227] underline">
          Your clubs
        </Link>
      </Door>
    );
  }
  if (invitation.state !== 'open') {
    return (
      <Door title="This invitation is closed" lead={CLOSED[invitation.state]}>
        <Link to="/clubs" className="text-sm font-semibold text-[#B03227] underline">
          Already a member? Open your clubs
        </Link>
      </Door>
    );
  }

  const title = `Join ${invitation.club}`;
  if (!account) {
    return (
      <Door
        title={title}
        lead={
          invitation.chef
            ? `This invitation is for ${invitation.chef}. Sign in first, then the orders under that name are yours.`
            : 'You are invited to their kitchen. Sign in first, then join.'
        }
      >
        <Link to={`/sign-in?next=${encodeURIComponent(`/join/${token}`)}`} className="[&>button]:w-full">
          <Button>Sign in to join</Button>
        </Link>
      </Door>
    );
  }

  const handleJoin = (event: FormEvent) => {
    event.preventDefault();
    const given = invitation.chef ?? name.trim();
    if (!given) {
      setProblem('Enter the name your club knows you by.');
      return;
    }
    setBusy(true);
    setProblem(null);
    acceptInvitation(token, given).then(
      ({ slug, status }) =>
        status === 'pending' ? setWaiting(true) : navigate(`/k/${slug}`, { replace: true }),
      (error: unknown) => {
        setProblem(messageOf(error));
        setBusy(false);
      },
    );
  };

  return (
    <Door
      title={title}
      lead={
        <>
          {invitation.role === 'admin' && 'You will be one of its organisers. '}
          {invitation.chef
            ? `You will take over the name ${invitation.chef} and its orders.`
            : invitation.needs_approval &&
              'An organiser checks each request and will see your name and email address.'}
        </>
      }
    >
      <form onSubmit={handleJoin} className="space-y-4" noValidate>
        {!invitation.chef && (
          <div>
            <label htmlFor="join-name" className={LABEL_CLASS}>
              Your name in the club
            </label>
            <input
              id="join-name"
              autoComplete="name"
              maxLength={80}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={FIELD_CLASS}
            />
          </div>
        )}
        {problem && <Problem>{problem}</Problem>}
        <Button type="submit" className="w-full" loading={busy}>
          {invitation.needs_approval ? 'Ask to join' : 'Join the kitchen'}
        </Button>
        <p className="text-xs text-[#54514C]">
          Signed in as <span className="break-all">{account.email}</span>.{' '}
          <button
            type="button"
            className="cursor-pointer font-semibold text-[#B03227] underline"
            onClick={() => void signOut()}
          >
            Use another account
          </button>
        </p>
      </form>
    </Door>
  );
}
