import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Door, DoorWaiting, Problem } from '@/components/club/Door';
import { Button } from '@/components/shared/Button';
import { finishGoogle, safeNext, signInWithLink } from '@/data-layer/account';
import { messageOf } from '@/data-layer/errors';

/** Where the email link and Google lead back to. */
export function ConfirmPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = safeNext(params.get('next'));
  const code = params.get('code');
  const link = params.get('token_hash');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(
    code || link ? null : 'This sign-in did not finish. Start again.',
  );

  // Google's answer works once, so it must not be sent twice
  const started = useRef(false);
  useEffect(() => {
    if (!code || started.current) return;
    started.current = true;
    finishGoogle(code).then(
      () => navigate(next, { replace: true }),
      (error: unknown) => setProblem(messageOf(error)),
    );
  }, [code, next, navigate]);

  if (problem) {
    return (
      <Door title="That did not work">
        <div className="space-y-4">
          <Problem>{problem}</Problem>
          <Link
            to={`/sign-in?next=${encodeURIComponent(next)}`}
            className="inline-block text-sm font-semibold text-[#B03227] underline"
          >
            Back to sign-in
          </Link>
        </div>
      </Door>
    );
  }
  if (code) return <DoorWaiting>Signing you in</DoorWaiting>;

  // A button, because mail programs open links by themselves and would use this one up
  return (
    <Door title="Come on in" lead="Press the button to finish signing in on this device.">
      <Button
        className="w-full"
        loading={busy}
        onClick={() => {
          setBusy(true);
          signInWithLink(link!).then(
            () => navigate(next, { replace: true }),
            (error: unknown) => setProblem(messageOf(error)),
          );
        }}
      >
        Sign in
      </Button>
    </Door>
  );
}
