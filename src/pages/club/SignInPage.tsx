import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { Door, DoorWaiting, Problem } from '@/components/club/Door';
import { Button } from '@/components/shared/Button';
import { ERROR_CLASS, FIELD_CLASS, LABEL_CLASS } from '@/components/shared/fieldStyles';
import {
  safeNext,
  sendSignInEmail,
  signInWays,
  signInWithCode,
  signInWithGoogle,
  type SignInWays,
} from '@/data-layer/account';
import { messageOf } from '@/data-layer/errors';
import { useAccount } from './useAccount';

export function SignInPage() {
  const account = useAccount();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));

  const [ways, setWays] = useState<SignInWays | null>(null);
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const [tries, setTries] = useState(0);
  useEffect(() => {
    let wanted = true;
    signInWays().then(
      (found) => wanted && setWays(found),
      () => wanted && setProblem('Sign-in could not be reached. Check your connection.'),
    );
    return () => {
      wanted = false;
    };
  }, [tries]);

  if (account) return <Navigate to={next} replace />;
  if (account === undefined) return <DoorWaiting>Checking the door</DoorWaiting>;

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  const handleEmail = (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address)) {
      setProblem('Enter your email address, such as name@college.edu.');
      return;
    }
    void attempt(async () => {
      await sendSignInEmail(address, next);
      setSentTo(address);
    });
  };

  const handleCode = (event: FormEvent) => {
    event.preventDefault();
    if (sentTo) void attempt(() => signInWithCode(sentTo, code.replace(/\D/g, '')));
  };

  if (sentTo) {
    return (
      <Door
        title="Check your email"
        lead={
          <>
            We sent a link and a 6-digit code to <strong className="break-all">{sentTo}</strong>. Open
            the link on any device, or type the code here.
          </>
        }
      >
        <form onSubmit={handleCode} className="space-y-4" noValidate>
          <div>
            <label htmlFor="sign-in-code" className={LABEL_CLASS}>
              6-digit code
            </label>
            <input
              id="sign-in-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              className={`${FIELD_CLASS} font-mono text-lg tracking-[0.3em]`}
            />
          </div>
          {problem && <Problem>{problem}</Problem>}
          <Button type="submit" className="w-full" loading={busy} disabled={code.replace(/\D/g, '').length < 6}>
            Sign in
          </Button>
          <p className="text-xs leading-relaxed text-[#54514C]">
            Nothing there? Look in spam, then{' '}
            <button
              type="button"
              className="cursor-pointer font-semibold text-[#B03227] underline"
              onClick={() => {
                setSentTo(null);
                setCode('');
                setProblem(null);
              }}
            >
              try again or use another address
            </button>
            .
          </p>
        </form>
      </Door>
    );
  }

  return (
    <Door title="Sign in to your kitchen" lead="New here? This also makes your account. There is no password to remember.">
      <div className="space-y-4">
        {!ways && !problem && <p role="status" className="text-sm text-[#54514C]">One moment...</p>}
        {ways?.google && (
          <Button
            variant="secondary"
            className="w-full"
            disabled={busy}
            onClick={() => void attempt(() => signInWithGoogle(next))}
          >
            Continue with Google
          </Button>
        )}
        {ways?.google && ways.email && (
          <p className="text-center font-mono text-[11px] uppercase tracking-wider text-[#66625C]">or</p>
        )}
        {ways?.email && (
          <form onSubmit={handleEmail} className="space-y-3" noValidate>
            <div>
              <label htmlFor="sign-in-email" className={LABEL_CLASS}>
                Email
              </label>
              <input
                id="sign-in-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={FIELD_CLASS}
              />
            </div>
            <Button type="submit" variant={ways.google ? 'outline' : 'primary'} className="w-full" loading={busy}>
              Email me a link
            </Button>
          </form>
        )}
        {ways && !ways.google && !ways.email && (
          <p className={ERROR_CLASS}>No way to sign in is switched on yet.</p>
        )}
        {problem && <Problem>{problem}</Problem>}
        {!ways && problem && (
          <Button
            variant="outline"
            onClick={() => {
              setProblem(null);
              setTries(tries + 1);
            }}
          >
            Try again
          </Button>
        )}
        <p className="text-xs text-[#54514C]">
          Only looking around?{' '}
          <Link to="/app" className="font-semibold text-[#B03227] underline">
            The demo needs no account
          </Link>
          .
        </p>
      </div>
    </Door>
  );
}
