import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { messageOf } from '@/data-layer/errors';
import { loadTill } from '@/data-layer/till';
import { useClub } from '@/store/clubContext';
import type { Till } from '@/utils/till';

export interface TillDesk {
  till: Till | null;
  problem: string | null;
  reload: () => Promise<void>;
  /** Does one thing, says how it went, and shows what is true now. Answers whether it worked. */
  act: (work: () => Promise<unknown>, done: string) => Promise<boolean>;
  person: (id: string | null) => string;
  event: (id: string | null) => string;
}

/** The Till as this person may see it. Kept in memory only, and read again when the club changes. */
export function useTill(wanted = true): TillDesk {
  const { id, people, readAt, me } = useClub()!;
  const [till, setTill] = useState<Till | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const holdsKey = me.keys.includes('till');

  const reload = useCallback(async () => {
    try {
      setTill(await loadTill(id));
      setProblem(null);
    } catch (error) {
      setProblem(messageOf(error));
    }
  }, [id]);
  useEffect(() => {
    if (wanted) void reload();
  }, [wanted, reload, readAt, holdsKey]);

  const act = async (work: () => Promise<unknown>, done: string) => {
    try {
      await work();
      toast.success(done);
      await reload();
      return true;
    } catch (error) {
      toast.error(messageOf(error), { duration: 8000 });
      // Most refusals mean that somebody else was faster
      await reload();
      return false;
    }
  };

  return {
    till,
    problem,
    reload,
    act,
    person: (who) => people.find((one) => one.id === who)?.name ?? 'Someone',
    event: (which) => till?.events.find((one) => one.id === which)?.name ?? 'The whole club',
  };
}
