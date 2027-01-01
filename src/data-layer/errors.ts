/** Someone else changed the same detail first, or removed the record. */
export type Clash =
  | { entity: string; id: string; deleted: true }
  | { entity: string; id: string; deleted?: false; column: string; theirs: unknown; yours: unknown };

/**
 * offline: no answer, worth trying again. signed-out: the login ended. gone: not there, or not
 * yours to see. clash: see above. refused: the answer is no, and the message says why.
 */
export type ClubErrorKind = 'offline' | 'signed-out' | 'gone' | 'clash' | 'refused';

export class ClubError extends Error {
  constructor(
    readonly kind: ClubErrorKind,
    message: string,
    readonly clashes: Clash[] = [],
  ) {
    super(message);
  }
}

interface Reply<T> {
  data: T;
  error: { message: string; code?: string; details?: string | null } | null;
  status: number;
}

/** Turns an answer from the database into its data, or into an error the screens understand. */
export async function answer<T>(asking: PromiseLike<Reply<T>>): Promise<T> {
  const { data, error, status } = await asking;
  if (!error) return data;
  if (status === 401 || error.code === 'PGRST301' || error.code === 'PGRST303') {
    throw new ClubError('signed-out', 'Your sign-in has ended. Sign in again to carry on.');
  }
  if (status === 0 || status === 408 || status === 429 || status >= 500) {
    throw new ClubError('offline', 'The club could not be reached. Check your connection.');
  }
  if (error.code === 'PT409' && error.details) {
    throw new ClubError('clash', error.message, JSON.parse(error.details) as Clash[]);
  }
  if (error.code === 'PT404') throw new ClubError('gone', error.message);
  // Only messages written for people are shown to people
  const ours = error.code?.startsWith('PT');
  throw new ClubError(
    'refused',
    ours ? error.message : 'That could not be saved. Something in it was not accepted.',
  );
}

export const messageOf = (error: unknown): string =>
  error instanceof ClubError ? error.message : 'Something went wrong. Please try again.';
