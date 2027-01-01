import { useEffect, useState } from 'react';
import { messageOf } from '@/data-layer/errors';
import { openReceipt, type Bucket } from '@/data-layer/till';

/** One receipt, read when it is shown and forgotten when it is not. */
export function Receipt({ path, label, bucket = 'receipts' }: { path: string; label: string; bucket?: Bucket }) {
  const [file, setFile] = useState<{ url: string; isPdf: boolean } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [large, setLarge] = useState(false);
  useEffect(() => {
    let wanted = true;
    let url: string | null = null;
    openReceipt(path, bucket).then(
      (opened) => {
        if (!wanted) return URL.revokeObjectURL(opened.url);
        url = opened.url;
        setFile(opened);
      },
      (error: unknown) => wanted && setProblem(messageOf(error)),
    );
    return () => {
      wanted = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path, bucket]);

  if (problem) return <p className="text-sm text-[#B03227]">{problem}</p>;
  if (!file) return <p className="text-sm text-[#54514C]">Opening {label.toLowerCase()}</p>;
  if (file.isPdf) {
    return (
      <a href={file.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sm font-semibold text-[#B03227] underline">
        Open {label.toLowerCase()} (PDF)
      </a>
    );
  }
  return (
    <button
      type="button"
      aria-expanded={large}
      onClick={() => setLarge(!large)}
      className={`cursor-zoom-in border border-[#292827]/40 bg-white ${large ? 'w-full cursor-zoom-out' : 'h-36 w-28'}`}
    >
      <img src={file.url} alt={label} className={large ? 'w-full' : 'h-full w-full object-cover object-top'} />
      <span className="sr-only">{large ? 'Make it smaller' : 'Make it larger'}</span>
    </button>
  );
}
