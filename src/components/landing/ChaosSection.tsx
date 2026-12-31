import { useRef } from 'react';
import { motion, useTransform, type MotionValue } from 'motion/react';
import { MessageCircleWarning, HelpCircle, CalendarX2 } from 'lucide-react';
import { useSceneProgress } from '@/hooks/useSceneProgress';
import { SectionMark } from './SectionMark';

const CHAOS_SLIPS = [
  {
    id: 'slip-1',
    tag: 'WhatsApp • 11:42 PM',
    text: '"Wait, did anyone book the projector for Friday or was that Siddharth?"',
    meta: 'Owner: Unknown',
    tilt: -2,
    from: { x: -46, y: 70, rotate: -13 },
    icon: MessageCircleWarning,
  },
  {
    id: 'slip-2',
    tag: 'Sticky Note',
    text: '"Sponsorship deck v4 FINAL_final2 — needs edits before 5 PM!"',
    meta: 'Deadline: Today?',
    tilt: 2,
    from: { x: 64, y: 130, rotate: 15 },
    icon: CalendarX2,
  },
  {
    id: 'slip-3',
    tag: 'Discord #general',
    text: '"Can someone handle registration desk + design + speaker pickup?"',
    meta: '3 tasks • 1 overloaded person',
    tilt: -1,
    from: { x: -90, y: 190, rotate: -9 },
    icon: HelpCircle,
  },
];

/** Large screens: three notes thrown down the right of the page, overlapping like they would */
const SLIP_PLACES = [
  'lg:z-10 lg:col-span-6 lg:col-start-1 lg:row-start-1 lg:mt-28 lg:-mr-3',
  'lg:col-span-6 lg:col-start-7 lg:row-start-1 lg:self-start',
  'sm:max-lg:col-span-2 lg:z-20 lg:col-span-8 lg:col-start-4 lg:row-start-2 lg:mt-1',
];

/** Blown about at different speeds, then caught on the board. */
function ChaosSlip({
  slip,
  progress,
  reach,
  className,
}: {
  slip: (typeof CHAOS_SLIPS)[number];
  progress: MotionValue<number>;
  reach: number;
  className: string;
}) {
  const { from, tilt, icon: Icon } = slip;
  const x = useTransform(progress, [0, 1], [from.x * reach, 0]);
  const y = useTransform(progress, [0, 1], [from.y * reach, 0]);
  const rotate = useTransform(progress, [0, 1], [tilt + (from.rotate - tilt) * reach, tilt]);

  return (
    <motion.div
      style={{ x, y, rotate }}
      className={`paper-slip rounded-[3px] border border-[#292827] p-4 shadow-[3px_3px_0px_#292827] lg:p-6 lg:shadow-[5px_5px_0px_#292827] ${className}`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="font-mono text-xs text-[#B03227] font-medium">
          {slip.tag}
        </span>
        <Icon className="h-4 w-4 text-[#66625C]" aria-hidden="true" />
      </div>
      <p className="text-base font-medium text-[#292827] leading-snug lg:text-xl lg:leading-snug">{slip.text}</p>
      <p className="mt-3 pt-2 border-t border-dashed border-[#292827]/20 font-mono text-xs text-[#66625C]">
        {slip.meta}
      </p>
    </motion.div>
  );
}

export function ChaosSection() {
  const boardRef = useRef<HTMLDivElement>(null);
  const { progress, reach } = useSceneProgress(boardRef, ['start end', 'center 0.6']);

  return (
    <section
      id="product"
      className="overflow-x-clip py-16 sm:py-24 lg:py-32 border-b border-[#292827]/15 bg-[#FAF6EC]/60"
    >
      <div className="page-x">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-x-12 lg:gap-y-4">
          <div className="lg:col-span-7">
            <SectionMark number="01">The problem</SectionMark>
            <h2 className="font-editorial text-[clamp(2.1rem,9vw,3rem)] leading-[1.02] tracking-[-0.03em] text-balance lg:text-[clamp(3rem,4.2vw,4.75rem)] text-[#292827]">
              Every great event starts with a little chaos.
            </h2>
          </div>
          <div className="lg:col-span-4 lg:col-start-1 lg:row-start-2 lg:pt-8">
            <p className="text-lg text-[#54514C] leading-relaxed">
              Club work rarely fails from a lack of effort. It slips when tasks stay buried in
              scrolling group chats, deadlines live in people&apos;s heads, and nobody sees who is
              already stretched thin.
            </p>
            <ul className="mt-7 divide-y divide-[#292827]/15 border-y border-[#292827]/15 text-base text-[#292827] [&>li]:py-3">
              <li className="flex items-center gap-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#C83E32]" aria-hidden="true" />
                <span>Responsibilities lost across chat threads</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#C83E32]" aria-hidden="true" />
                <span>Deadlines noticed only the night before</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#C83E32]" aria-hidden="true" />
                <span>No clear answer to &ldquo;are we actually ready?&rdquo;</span>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-7 lg:col-start-6 lg:row-start-2">
            <div ref={boardRef} className="relative grid gap-5 sm:grid-cols-2 lg:-mt-24 lg:grid-cols-12 lg:gap-0">
              {CHAOS_SLIPS.map((slip, index) => (
                <ChaosSlip
                  key={slip.id}
                  slip={slip}
                  progress={progress}
                  reach={reach}
                  className={SLIP_PLACES[index]}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
