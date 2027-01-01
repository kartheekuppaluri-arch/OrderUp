import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/shared/Button';
import { addComment, deleteComment, orderComments, type OrderComment } from '@/data-layer/clubs';
import { messageOf } from '@/data-layer/errors';
import { useClub } from '@/store/clubContext';
import { formatRelativeTimestamp } from '@/utils/dateUtils';

/** The conversation about one order. Read again whenever the club is, so replies appear by themselves. */
export function Comments({ orderId }: { orderId: string }) {
  const club = useClub()!;
  const [comments, setComments] = useState<OrderComment[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  // Kept over a failed try, so sending again after a lost answer cannot post it twice
  const draft = useRef(crypto.randomUUID());

  useEffect(() => {
    let wanted = true;
    orderComments(orderId).then(
      (found) => {
        if (!wanted) return;
        setComments(found);
        setProblem(null);
      },
      (error: unknown) => wanted && setProblem(messageOf(error)),
    );
    return () => {
      wanted = false;
    };
  }, [orderId, club.readAt, version]);

  const attempt = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setProblem(null);
    try {
      await action();
      setVersion((now) => now + 1);
      return true;
    } catch (error) {
      setProblem(messageOf(error));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const send = async (event: FormEvent) => {
    event.preventDefault();
    const body = text.trim();
    if (!body || busy) return;
    if (await attempt(() => addComment(club.id, orderId, body, draft.current))) {
      draft.current = crypto.randomUUID();
      setText('');
    }
  };
  const nameOf = (id: string | null) => club.people.find((person) => person.id === id)?.name ?? 'Someone who left';

  return (
    <section aria-label="Comments">
      <h3 className="mb-1.5 font-mono text-[11px] tracking-wider text-[#66625C] uppercase">Comments</h3>
      {comments === null && !problem && <p className="text-xs text-[#54514C]">Reading the comments…</p>}
      <ul className="space-y-2.5">
        {comments?.map((comment) => (
          <li key={comment.id} className="border-l-2 border-[#292827]/25 pl-3">
            <p className="text-xs text-[#54514C]">
              <strong className="font-semibold text-[#292827]">{nameOf(comment.author_id)}</strong>{' '}
              {formatRelativeTimestamp(comment.created_at)}
              {(comment.author_id === club.me.id || club.me.role !== 'member') && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void attempt(() => deleteComment(comment.id))}
                  className="tap ml-2 cursor-pointer underline hover:text-[#B03227]"
                >
                  Delete<span className="sr-only"> this comment</span>
                </button>
              )}
            </p>
            <p className="mt-0.5 text-sm break-words whitespace-pre-wrap text-[#292827]">{comment.body}</p>
          </li>
        ))}
      </ul>
      {problem && (
        <p role="alert" className="mt-2 text-xs font-medium text-[#B03227]">
          {problem}
        </p>
      )}
      <form onSubmit={send} className="mt-2.5 flex items-end gap-2">
        <textarea
          value={text}
          rows={1}
          maxLength={2000}
          onChange={(event) => setText(event.target.value)}
          aria-label="Write a comment"
          placeholder="Write a comment"
          className="min-h-10 w-full min-w-0 rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827] focus:border-[#C83E32] max-lg:min-h-11"
        />
        <Button type="submit" variant="outline" size="sm" loading={busy}>
          Send
        </Button>
      </form>
    </section>
  );
}
