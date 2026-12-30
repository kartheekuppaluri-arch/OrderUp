import { motion, useScroll, useTransform } from 'motion/react';
import { useIsCompact } from '@/hooks/useMediaQuery';
import { useCalmMotion } from '@/utils/motion';

const MARQUEE_ITEMS = [
  'PLAN IT.',
  'ASSIGN IT.',
  'TRACK IT.',
  'SERVE IT.',
  "GOOD EVENTS DON'T JUST HAPPEN.",
  'THEY GET ORGANISED.',
];

/** The order rail: it only moves when the visitor pushes the page, and backs up when they do. */
export function EditorialMarquee() {
  const calm = useCalmMotion();
  const pace = useIsCompact() ? -0.22 : -0.45;
  const { scrollY } = useScroll();
  const x = useTransform(scrollY, (value) => value * pace);

  const track = MARQUEE_ITEMS.map((item) => (
    <span key={item} className="inline-flex shrink-0 items-center gap-6 pr-6">
      <span className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#F5EEDC] sm:text-sm">
        {item}
      </span>
      <span className="h-1.5 w-1.5 rounded-full bg-[#C83E32]" aria-hidden="true" />
    </span>
  ));

  return (
    <div className="select-none overflow-hidden border-y border-[#292827] bg-[#292827] py-3.5">
      <motion.div className="flex w-max" style={{ x: calm ? 0 : x }} data-rail>
        <div className="flex">{track}</div>
        {/* Long enough for the widest screens; the rail has left the page before it runs out */}
        {[1, 2, 3].map((copy) => (
          <div key={copy} aria-hidden="true" className="flex">
            {track}
          </div>
        ))}
      </motion.div>
    </div>
  );
}
