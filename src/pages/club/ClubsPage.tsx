import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Door, DoorWaiting, Problem } from '@/components/club/Door';
import { Button } from '@/components/shared/Button';
import { FIELD_CLASS, LABEL_CLASS } from '@/components/shared/fieldStyles';
import { signOut } from '@/data-layer/account';
import { createClub, myClubs, type ClubSummary } from '@/data-layer/clubs';
import { messageOf } from '@/data-layer/errors';
import { useAccount } from './useAccount';

const ROLE = { owner: 'Owner', admin: 'Organiser', member: 'Member' } as const;

/** "Robotics & AI Club" becomes robotics-ai-club. */
const addressFrom = (name: string) =>
  name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40)
    .replace(/^-+|-+$/g, '');

export function ClubsPage() {
  const account = useAccount();
  const [clubs, setClubs] = useState<ClubSummary[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const load = useCallback(() => {
    setProblem(null);
    myClubs().then(setClubs, (error: unknown) => setProblem(messageOf(error)));
  }, []);
  useEffect(() => {
    if (account) load();
  }, [account, load]);

  if (account === null) return <Navigate to="/sign-in?next=/clubs" replace />;
  if (!account || (!clubs && !problem)) return <DoorWaiting>Looking for your clubs</DoorWaiting>;

  const makesFirst = clubs?.length === 0;
  return (
    <Door
      title={makesFirst ? 'Open your first kitchen' : 'Your clubs'}
      lead={
        makesFirst &&
        'Start one for your club below. Joining an existing club? Open the invitation link an organiser sent you.'
      }
    >
      <div className="space-y-5">
        {problem && (
          <>
            <Problem>{problem}</Problem>
            <Button variant="outline" onClick={load}>
              Try again
            </Button>
          </>
        )}

        {clubs && clubs.length > 0 && (
          <ul className="divide-y divide-dashed divide-[#292827]/25">
            {clubs.map((club) => (
              <li key={club.id}>
                {club.status === 'active' ? (
                  <Link
                    to={`/k/${club.slug}`}
                    className="group flex min-h-14 items-center justify-between gap-3 py-2"
                  >
                    <span className="min-w-0">
                      <span className="block font-semibold break-words group-hover:text-[#B03227]">
                        {club.name}
                      </span>
                      <span className="text-xs text-[#54514C]">{ROLE[club.role]}</span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </Link>
                ) : (
                  <div className="min-h-14 py-2">
                    <p className="font-semibold break-words">{club.name}</p>
                    <p className="text-xs text-[#875C0C]">
                      {club.status === 'pending'
                        ? 'Waiting for an organiser to let you in'
                        : 'Your access is paused. Ask an organiser.'}
                    </p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        {clubs &&
          (makesFirst || starting ? (
            <NewClub />
          ) : (
            <Button variant="outline" onClick={() => setStarting(true)}>
              Start another club
            </Button>
          ))}

        <p className="border-t border-dashed border-[#292827]/25 pt-4 text-xs text-[#54514C]">
          Signed in as <span className="break-all">{account.email}</span>.{' '}
          <button
            type="button"
            className="cursor-pointer font-semibold text-[#B03227] underline"
            onClick={() => void signOut()}
          >
            Sign out
          </button>
        </p>
      </div>
    </Door>
  );
}

function NewClub() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [address, setAddress] = useState<string | null>(null);
  const [yourName, setYourName] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const slug = address ?? addressFrom(name);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim().length < 2 || !yourName.trim()) {
      setProblem('Enter the name of your club and your own name.');
      return;
    }
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length < 3) {
      setProblem('The address needs at least 3 letters or numbers. Only small letters, numbers and dashes.');
      return;
    }
    setBusy(true);
    setProblem(null);
    createClub({ name, slug, yourName, description: '' }).then(
      (club) => navigate(`/k/${club.slug}`),
      (error: unknown) => {
        setProblem(messageOf(error));
        setBusy(false);
      },
    );
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div>
        <label htmlFor="club-name" className={LABEL_CLASS}>
          Club name
        </label>
        <input
          id="club-name"
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="e.g. Robotics Club"
          className={FIELD_CLASS}
        />
      </div>
      <div>
        <label htmlFor="club-address" className={LABEL_CLASS}>
          Address
        </label>
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-xs text-[#54514C]">/k/</span>
          <input
            id="club-address"
            maxLength={40}
            autoCapitalize="none"
            spellCheck={false}
            value={slug}
            onChange={(event) => setAddress(event.target.value.toLowerCase())}
            className={`${FIELD_CLASS} font-mono`}
          />
        </div>
        <p className="mt-1 text-xs text-[#54514C]">Where your club will find its kitchen. It cannot be changed later.</p>
      </div>
      <div>
        <label htmlFor="club-owner" className={LABEL_CLASS}>
          Your name
        </label>
        <input
          id="club-owner"
          autoComplete="name"
          maxLength={80}
          value={yourName}
          onChange={(event) => setYourName(event.target.value)}
          className={FIELD_CLASS}
        />
      </div>
      {problem && <Problem>{problem}</Problem>}
      <Button type="submit" className="w-full" loading={busy}>
        Open the kitchen
      </Button>
    </form>
  );
}
