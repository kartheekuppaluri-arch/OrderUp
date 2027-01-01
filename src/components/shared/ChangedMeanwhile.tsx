interface ChangedMeanwhileProps<T> {
  /** The record as it was when the form was filled in. */
  before: T | null | undefined;
  /** The record as it is now. Undefined when it was deleted. */
  now: T | undefined;
  /** The fields this form can save, with the names people know them by. */
  labels: Partial<Record<keyof T, string>>;
}

/** Says so, before saving, when someone else changed the record that is open in a form. */
export function ChangedMeanwhile<T extends object>({ before, now, labels }: ChangedMeanwhileProps<T>) {
  if (!before || before === now) return null;
  const changed = now
    ? (Object.keys(labels) as Array<keyof T>).filter(
        (key) => JSON.stringify(before[key] ?? null) !== JSON.stringify(now[key] ?? null),
      )
    : [];
  if (now && changed.length === 0) return null;

  return (
    <p
      role="status"
      className="rounded-[4px] border border-[#C48A1E]/50 bg-[#F9EED6] px-3 py-2 text-xs leading-relaxed text-[#292827]"
    >
      {now
        ? `Someone else just changed the ${changed.map((key) => labels[key]).join(', ')}. Only what you change here will be saved.`
        : 'Someone else just deleted this. Your changes here cannot be saved.'}
    </p>
  );
}
