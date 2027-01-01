/**
 * What a form really changed, compared with the record it was filled from. Saving only this means
 * that someone else's change to another field of the same record survives.
 */
export function changedFields<T extends object, U extends object>(before: T, after: U): Partial<U> {
  const known = before as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(after).filter(
      ([key, value]) => JSON.stringify(known[key] ?? null) !== JSON.stringify(value ?? null),
    ),
  ) as Partial<U>;
}
