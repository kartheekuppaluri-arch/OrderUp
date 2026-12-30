import { useState } from 'react';

/** Keeps the last real value, so a dialog can still show it while it animates out. */
export function useRetained<T>(value: T | null): T | null {
  const [retained, setRetained] = useState(value);
  if (value !== null && value !== retained) setRetained(value);
  return value ?? retained;
}
