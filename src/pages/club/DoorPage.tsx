import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, CircleAlert, Search, X } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { Door } from '@/components/club/Door';
import { Scanner } from '@/components/club/guests/Scanner';
import { ClubError, messageOf } from '@/data-layer/errors';
import { admitByHand, findAtDoor, lookAtDoor, scanTicket, undoAtDoor } from '@/data-layer/guests';
import { cn } from '@/utils/cn';
import { ticketIn, type DoorLook, type ScanResult } from '@/utils/guests';
import { timeOf } from '@/utils/service';

/** Colour, a word, a shape and a vibration: one of them gets through in any light and any noise. */
const LOOK = {
  in: { word: 'Come in', icon: Check, tone: 'bg-[#1F6B45] text-white', buzz: [80] },
  already: { word: 'Already inside', icon: CircleAlert, tone: 'bg-[#F0B94B] text-[#1D1C1B]', buzz: [80, 80, 80] },
  waiting: { word: 'On the waiting list', icon: CircleAlert, tone: 'bg-[#F0B94B] text-[#1D1C1B]', buzz: [80, 80, 80] },
  cancelled: { word: 'Cancelled ticket', icon: X, tone: 'bg-[#B3261E] text-white', buzz: [400] },
  unknown: { word: 'Not a ticket for this', icon: X, tone: 'bg-[#B3261E] text-white', buzz: [400] },
  offline: { word: 'No answer, scan again', icon: X, tone: 'bg-[#FAF6EC] text-[#1D1C1B]', buzz: [400] },
} as const;
type Shown = (ScanResult | { result: 'offline' }) & { key: string };
const LINK = 'inline-flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4';

/** One job, one hand, one second per guest. Works without a login, for as long as the pass does. */
export function DoorPage() {
  const pass = useLocation().hash.slice(1);
  const [door, setDoor] = useState<DoorLook | null>(null);
  const [session, setSession] = useState<string | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [ended, setEnded] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [found, setFound] = useState<Array<{ id: string; name: string; number: number; inside: boolean }> | null>(null);
  const sending = useRef(false);
  /** A scan without an answer keeps its number, so scanning again cannot count twice. */
  const unanswered = useRef(new Map<string, string>());

  const refuse = useCallback((error: unknown) => {
    if (error instanceof ClubError && error.kind === 'gone') setEnded(error.message);
    else setProblem(messageOf(error));
  }, []);
  const look = useCallback(() => lookAtDoor(pass, session).then((now) => { setDoor(now); setProblem(null); }, refuse), [pass, session, refuse]);
  useEffect(() => {
    void look();
    const timer = setInterval(() => document.visibilityState === 'visible' && void look(), 15_000);
    return () => clearInterval(timer);
  }, [look]);
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    const hold = () => {
      if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((got) => { lock = got; }, () => {});
    };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => {
      document.removeEventListener('visibilitychange', hold);
      void lock?.release();
    };
  }, []);

  const show = (result: ScanResult | { result: 'offline' }) => {
    setShown({ ...result, key: crypto.randomUUID() });
    navigator.vibrate?.([...LOOK[result.result].buzz]);
    if ('inside' in result && result.inside !== undefined) setDoor((now) => now && { ...now, inside: result.inside! });
  };
  const letIn = async (what: string, ask: (request: string) => Promise<ScanResult>) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    const request = unanswered.current.get(what) ?? crypto.randomUUID();
    unanswered.current.set(what, request);
    try {
      const result = await ask(request);
      unanswered.current.delete(what);
      setProblem(null);
      show(result);
    } catch (error) {
      if (error instanceof ClubError && error.kind === 'offline') show({ result: 'offline' });
      else refuse(error);
    }
    sending.current = false;
    setBusy(false);
  };
  const scanned = (raw: string) => {
    if (sending.current) return false;
    const code = ticketIn(raw);
    if (!code) show({ result: 'unknown' });
    else void letIn(`${session}:${code}`, (request) => scanTicket(pass, code, request, session));
    return true;
  };

  if (ended) return <Door title="This door is closed" lead={ended} />;
  const { icon: Icon, word, tone } = LOOK[shown?.result ?? 'in'];
  const person = shown && 'name' in shown ? shown : null;
  return (
    <div className="flex min-h-dvh flex-col bg-[#1D1C1B] px-4 py-4 text-[#FAF6EC]">
      <header className="mx-auto flex w-full max-w-lg items-baseline justify-between gap-4">
        <div className="min-w-0">
          <h1 className="truncate font-editorial text-xl">{door?.event ?? 'The door'}</h1>
          <p className="truncate text-xs text-[#D8D1C2]">{door ? `${door.label}, until ${timeOf(door.expires_at)}` : 'Opening'}</p>
        </div>
        {door && <p className="shrink-0 text-right"><span className="font-mono text-2xl tabular-nums">{door.inside}</span><span className="block text-xs text-[#D8D1C2]">of {door.expected} inside</span></p>}
      </header>
      <main className="mx-auto mt-3 w-full max-w-lg flex-1 space-y-4">
        {problem && <p role="alert" className="border-l-4 border-[#F0B94B] pl-3 font-semibold">{problem}</p>}
        {door && door.sessions.length > 0 && (
          <label className="flex items-center gap-3 text-sm">
            For
            <select value={session ?? ''} onChange={(event) => { setSession(event.target.value || null); setShown(null); setFound(null); setText(''); }}
              className="min-h-11 min-w-0 flex-1 rounded-[4px] border border-[#FAF6EC]/50 bg-[#1D1C1B] px-3 text-base">
              <option value="">the whole event</option>
              {door.sessions.map((one) => <option key={one.id} value={one.id}>{timeOf(one.starts_at)} {one.title}</option>)}
            </select>
          </label>
        )}
        <Scanner onCode={scanned} />
        <div aria-live="assertive" className="min-h-32">
          {shown ? (
            <div key={shown.key} className={cn('flex min-h-32 items-center gap-4 p-4', tone)}>
              <Icon className="h-14 w-14 shrink-0" strokeWidth={3} aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-2xl leading-tight font-bold">{word}</p>
                {person?.name && <p className="text-lg break-words">{person.name}, ticket {person.number}</p>}
                {shown.result === 'already' && person?.at && <p>since {timeOf(person.at)}</p>}
                {shown.result === 'in' && person?.check_in && (
                  <button type="button" className={LINK} onClick={() => void undoAtDoor(pass, person.check_in!).then(() => { setShown(null); void look(); }, refuse)}>Undo</button>
                )}
              </div>
            </div>
          ) : <p role="status" className="pt-2 text-[#D8D1C2]">{busy ? 'Checking' : 'Hold a ticket in front of the camera.'}</p>}
        </div>
        <form className="space-y-2" onSubmit={(event) => {
          event.preventDefault();
          if (text.trim()) void findAtDoor(pass, text, session).then(setFound, refuse);
        }}>
          <label htmlFor="door-find" className="block text-sm">No ticket? Find them by name or number</label>
          <div className="flex gap-2">
            <input id="door-find" value={text} autoComplete="off" onChange={(event) => { setText(event.target.value); setFound(null); }}
              className="min-h-12 min-w-0 flex-1 rounded-[4px] border border-[#FAF6EC]/50 bg-transparent px-3 text-base" />
            <button type="submit" aria-label="Find" className="grid h-12 w-12 cursor-pointer place-items-center rounded-[4px] border border-[#FAF6EC]"><Search className="h-5 w-5" aria-hidden="true" /></button>
          </div>
          {found?.length === 0 && <p>Nobody found. Write at least three letters of the name.</p>}
          {found && found.length > 0 && (
            <ul className="divide-y divide-[#FAF6EC]/25 border-y border-[#FAF6EC]/40">
              {found.map((one) => (
                <li key={one.id} className="flex items-center justify-between gap-3 py-1.5">
                  <span className="min-w-0 break-words">{one.name} <span className="font-mono text-sm text-[#D8D1C2]">{one.number}</span></span>
                  {one.inside ? <span className="text-sm">Inside</span> : (
                    <button type="button" className={`${LINK} shrink-0`} onClick={() => void letIn(`${session}:${one.id}`, (request) => admitByHand(pass, one.id, request, session)).then(() => { setFound(null); setText(''); })}>
                      Let in<span className="sr-only"> {one.name}</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </form>
      </main>
    </div>
  );
}
