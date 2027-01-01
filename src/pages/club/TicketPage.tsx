import { useEffect, useState } from 'react';
import { Copy } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { Door, DoorWaiting, Problem } from '@/components/club/Door';
import { QrCode } from '@/components/club/guests/QrCode';
import { Button } from '@/components/shared/Button';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { messageOf } from '@/data-layer/errors';
import { cancelTicket, myTicket } from '@/data-layer/guests';
import { formatShortDate } from '@/utils/dateUtils';
import type { Ticket } from '@/utils/guests';
import { dayOf, timeOf } from '@/utils/service';
import { dropTicket } from './keptTickets';

/** The secret is behind the #, which browsers never send to a server or to the next page. */
export function TicketPage() {
  const { hash } = useLocation();
  const secret = hash.slice(1);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let wanted = true;
    const load = () => {
      if (document.visibilityState !== 'visible') return;
      myTicket(secret).then(
        (found) => {
          if (!wanted) return;
          setTicket(found);
          setProblem(null);
        },
        (error: unknown) => wanted && setProblem(messageOf(error)),
      );
    };
    load();
    // Somebody on the waiting list looks again when they come back to the page
    document.addEventListener('visibilitychange', load);
    return () => {
      wanted = false;
      document.removeEventListener('visibilitychange', load);
    };
  }, [secret, round]);

  if (!ticket) {
    if (!problem) return <DoorWaiting>Opening your ticket</DoorWaiting>;
    return <Door title="Your ticket did not open"><div className="space-y-4"><Problem>{problem}</Problem><Button variant="outline" onClick={() => setRound(round + 1)}>Try again</Button></div></Door>;
  }
  if (ticket.state === 'unknown') return <Door title="There is no ticket here" lead="The link may be incomplete, or the event is over and the details are erased." />;
  if (ticket.state === 'cancelled') return <Door title={ticket.event} lead="This ticket is cancelled, and your details are erased. You can sign up again with the club's link." />;

  const copy = () => navigator.clipboard.writeText(window.location.href).then(() => toast.success('Copied. Keep it where you will find it.'), () => toast.error('Could not copy. Bookmark this page instead.'));
  return (
    <Door title={ticket.event} lead={<>{ticket.club}, {formatShortDate(ticket.date)}{ticket.place && `, ${ticket.place}`}</>}>
      {problem && <div className="mb-4"><Problem>{problem} This is how your ticket was a moment ago.</Problem></div>}
      {ticket.code ? (
        <>
          <QrCode text={ticket.code} label="Your ticket as a QR code" className="mx-auto w-full max-w-72" />
          <p className="mt-3 text-center font-editorial text-2xl break-words">{ticket.name}</p>
          <p className="text-center font-mono text-sm">Ticket {ticket.number}</p>
          <p className="mt-4 text-sm">Show this at the door. A screenshot works too, and it lets one person in once.</p>
        </>
      ) : (
        <>
          <p className="font-editorial text-2xl">You are on the waiting list</p>
          <p className="mt-2 text-sm">{ticket.ahead === 0 ? 'You are next.' : `${ticket.ahead} ahead of you.`} If a place comes free, your ticket appears on this page. Look again before you set off: nobody sends you a message.</p>
        </>
      )}
      {ticket.sessions.length > 0 && (
        <ul className="mt-5 divide-y divide-dashed divide-[#292827]/25 border-y border-[#292827]/40 text-sm">
          {ticket.sessions.map((one) => (
            <li key={one.starts_at + one.title} className="flex gap-4 py-2">
              <span className="shrink-0 font-mono tabular-nums">{dayOf(one.starts_at) !== ticket.date && `${formatShortDate(dayOf(one.starts_at))} `}{timeOf(one.starts_at)}</span>
              <span className="min-w-0 break-words">{one.title}{one.place && <span className="text-[#54514C]">, {one.place}</span>}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-5 space-y-3">
        <p className="text-sm font-semibold">Save this page. It is the only way back to your ticket.</p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Button variant="outline" size="sm" leftIcon={<Copy className="h-3.5 w-3.5" />} onClick={() => void copy()}>Copy the link</Button>
          <button type="button" className="min-h-11 cursor-pointer text-sm font-semibold text-[#B03227] underline" onClick={() => setAsking(true)}>I cannot come</button>
        </div>
        <p className="text-xs text-[#54514C]">Questions about your details: <span className="break-words">{ticket.contact}</span></p>
      </div>
      <ConfirmationDialog open={asking} onClose={() => setAsking(false)} title="Give up your place?" description="Your name and answers are erased at once, and the place goes to the next person waiting. This cannot be undone."
        confirmLabel="Give it up" onConfirm={() => void cancelTicket(secret).then(() => { dropTicket(secret); setRound(round + 1); }, (error: unknown) => toast.error(messageOf(error)))} />
    </Door>
  );
}
