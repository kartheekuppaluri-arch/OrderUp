/** Splits text into lowercase words, keeping suffixes such as "c++" and "c#" intact. */
export function tokenizeWords(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}]+(?:\+\+|#)?/gu) ?? [];
}

function isSameWord(a: string, b: string): boolean {
  // Tolerate simple plurals ("poster" / "posters"), but not for short words like "AV"
  return a === b || (Math.min(a.length, b.length) >= 4 && (a === `${b}s` || b === `${a}s`));
}

/** True when every word of `phrase` appears in order, side by side, as whole words of `words`. */
export function containsPhrase(words: string[], phrase: string): boolean {
  const target = tokenizeWords(phrase);
  if (target.length === 0) return false;
  return words.some((_, start) =>
    target.every((word, offset) => {
      const candidate = words[start + offset];
      return candidate !== undefined && isSameWord(candidate, word);
    }),
  );
}
