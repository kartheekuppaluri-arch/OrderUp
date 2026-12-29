const MARQUEE_ITEMS = [
  'PLAN IT.',
  'ASSIGN IT.',
  'TRACK IT.',
  'SERVE IT.',
  "GOOD EVENTS DON'T JUST HAPPEN.",
  'THEY GET ORGANISED.',
];

export function EditorialMarquee() {
  const track = (
    <div className="flex items-center gap-6 pr-6">
      {MARQUEE_ITEMS.map((item, idx) => (
        <span key={`${item}-${idx}`} className="inline-flex items-center gap-6 shrink-0">
          <span className="font-mono text-xs sm:text-sm font-semibold uppercase tracking-[0.18em] text-[#F5EEDC]">
            {item}
          </span>
          <span className="h-1.5 w-1.5 rounded-full bg-[#C83E32]" aria-hidden="true" />
        </span>
      ))}
    </div>
  );

  return (
    <div
      className="bg-[#292827] border-y border-[#292827] py-3.5 overflow-hidden select-none"
      aria-label="Product workflow motto"
    >
      <div className="animate-marquee">
        {track}
        <div aria-hidden="true" className="flex">
          {track}
        </div>
      </div>
    </div>
  );
}
