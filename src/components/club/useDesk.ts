import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { messageOf } from '@/data-layer/errors';
import { useClub, type ClubKey } from '@/store/clubContext';

export interface Desk<T> {
  data: T | null;
  problem: string | null;
  reload: () => Promise<void>;
  /** Does one thing, says how it went, and shows what is true now. Answers whether it worked. */
  act: (work: () => Promise<unknown>, done: string) => Promise<boolean>;
  person: (id: string | null) => string;
}

/**
 * Records beside the kitchen, as this person may see them, most of them behind a key. Kept in memory only, read again when the club
 * changes, and never changed ahead of the server.
 */
export function useDesk<T>(load: (club: string) => Promise<T>, key: ClubKey | null, wanted = true): Desk<T> {
  const { id, people, readAt, me } = useClub()!;
  const [data, setData] = useState<T | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const holdsKey = key === null || me.keys.includes(key);

  const reload = useCallback(async () => {
    try {
      setData(await load(id));
      setProblem(null);
    } catch (error) {
      setProblem(messageOf(error));
    }
  }, [id, load]);
  useEffect(() => {
    if (wanted) void reload();
  }, [wanted, reload, readAt, holdsKey]);

  const act = async (work: () => Promise<unknown>, done: string) => {
    let worked = true;
    try {
      await work();
      toast.success(done);
    } catch (error) {
      worked = false;
      toast.error(messageOf(error), { duration: 8000 });
    }
    // Most refusals mean that somebody else was faster
    await reload();
    return worked;
  };

  return { data, problem, reload, act, person: (who) => people.find((one) => one.id === who)?.name ?? 'Someone' };
}
