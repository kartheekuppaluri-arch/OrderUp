import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Door, DoorWaiting, Problem } from '@/components/club/Door';
import { Field } from '@/components/club/formParts';
import { Button } from '@/components/shared/Button';
import { FIELD_CLASS } from '@/components/shared/fieldStyles';
import { messageOf } from '@/data-layer/errors';
import { lookAtSignUp, signUp } from '@/data-layer/guests';
import { formatShortDate } from '@/utils/dateUtils';
import { newSecret, type SignUpLook } from '@/utils/guests';
import { keptTickets, keepTicket } from './keptTickets';

const SHUT = { closed: 'This sign-up is not open. Check the link, or ask the club.', over: 'Sign-ups for this event are over.', full: 'Every place is taken, and there is no waiting list.' };

export function SignUpPage({ address }: { address: string }) {
  const navigate = useNavigate();
  const [look, setLook] = useState<SignUpLook | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [adult, setAdult] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  // One secret per visit: sending again after a lost reply finds the same place instead of taking two
  const [secret] = useState(newSecret);
  const kept = keptTickets().find((one) => one.address === address);

  useEffect(() => {
    let wanted = true;
    lookAtSignUp(address).then((found) => wanted && setLook(found), (error: unknown) => wanted && setProblem(messageOf(error)));
    return () => {
      wanted = false;
    };
  }, [address]);

  if (!look && problem) {
    return <Door title="The sign-up did not open"><div className="space-y-4"><Problem>{problem}</Problem><Button variant="outline" onClick={() => window.location.reload()}>Try again</Button></div></Door>;
  }
  if (!look) return <DoorWaiting>Opening the sign-up</DoorWaiting>;
  const yours = kept && <Link to={`/ticket#${kept.secret}`} className="tap font-semibold text-[#B03227] underline">Open the ticket kept on this device</Link>;
  if (look.state === 'closed' || look.state === 'over' || look.state === 'full') {
    return <Door title={look.state === 'closed' ? 'Nothing to sign up for here' : look.event} lead={SHUT[look.state]}>{yours}</Door>;
  }

  const mailIsFine = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const missing = look.questions.filter((one) => one.required && !answers[one.id]?.trim());
  const waiting = look.state === 'waiting';
  return (
    <Door title={look.event} lead={<>{look.club}, {formatShortDate(look.date)}{look.place && `, ${look.place}`}</>}>
      {look.intro && <p className="mb-5 text-sm break-words whitespace-pre-line">{look.intro}</p>}
      {yours && <p className="mb-5 text-sm">{yours}</p>}
      {waiting && <p className="mb-5 border-l-2 border-[#875C0C] pl-3 text-sm">Every place is taken. You can join the waiting list, and a place that comes free goes to whoever waits longest.</p>}
      <form noValidate className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (busy || !name.trim() || !mailIsFine || missing.length > 0 || !adult) return;
        setBusy(true);
        setProblem(null);
        signUp(address, secret, { name: name.trim(), email: email.trim(), answers, adult }).then(
          () => {
            keepTicket({ address, secret, event: look.event });
            navigate(`/ticket#${secret}`, { replace: true, state: { fresh: true } });
          },
          (error: unknown) => {
            setProblem(messageOf(error));
            setBusy(false);
          },
        );
      }}>
        <Field label="Your name" error={tried && !name.trim() && 'Write your name.'}>
          <input autoComplete="name" maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className={FIELD_CLASS} />
        </Field>
        <Field label="Email" hint="So the club can reach you about this event." error={tried && !mailIsFine && 'Write your email address.'}>
          <input type="email" autoComplete="email" maxLength={200} value={email} onChange={(event) => setEmail(event.target.value)} className={FIELD_CLASS} />
        </Field>
        {look.questions.map((one) => {
          const label = one.required ? one.label : `${one.label} (optional)`;
          const answerIs = (text: string) => setAnswers({ ...answers, [one.id]: text });
          return (
            <Field key={one.id} label={label} error={tried && missing.includes(one) && 'Please answer this.'}>
              {one.kind === 'choice' ? (
                <select value={answers[one.id] ?? ''} onChange={(event) => answerIs(event.target.value)} className={FIELD_CLASS}>
                  <option value="">Choose</option>
                  {one.options!.map((option) => <option key={option}>{option}</option>)}
                </select>
              ) : <input maxLength={500} value={answers[one.id] ?? ''} onChange={(event) => answerIs(event.target.value)} className={FIELD_CLASS} />}
            </Field>
          );
        })}
        <div>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" checked={adult} onChange={(event) => setAdult(event.target.checked)} className="h-5 w-5 shrink-0 accent-[#C83E32]" />
            I am 18 or older
          </label>
          {tried && !adult && <p role="alert" className="text-xs font-medium text-[#B03227]">This form is for people who are 18 or older. If you are younger, please ask the club directly.</p>}
        </div>
        <p className="border-t border-dashed border-[#292827]/30 pt-4 text-xs leading-relaxed text-[#54514C]">
          {look.club} uses what you write here only for this event. It is erased {look.keep_days} days after it, or at once when you cancel. Questions about your details: <span className="break-words">{look.contact}</span>
        </p>
        {problem && <Problem>{problem}</Problem>}
        <Button type="submit" className="w-full" loading={busy}>{waiting ? 'Join the waiting list' : 'Sign up'}</Button>
      </form>
    </Door>
  );
}
