import { useRef } from 'react';
import { motion, useTransform, type MotionValue } from 'motion/react';
import { MessageCircleWarning, HelpCircle, CalendarX2 } from 'lucide-react';
import { Badge } from '@/components/shared/Badge';
import { useSceneProgress } from '@/hooks/useSceneProgress';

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
      className={`paper-slip rounded-[3px] border border-[#292827] p-4 shadow-[3px_3px_0px_#292827] ${className}`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-[#B03227] font-semibold">
          {slip.tag}
        </span>
        <Icon className="h-4 w-4 text-[#66625C]" aria-hidden="true" />
      </div>
      <p className="text-sm font-medium text-[#292827] leading-snug">{slip.text}</p>
      <p className="mt-3 pt-2 border-t border-dashed border-[#292827]/20 font-mono text-[11px] text-[#66625C]">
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
      className="overflow-x-clip py-16 sm:py-24 border-b border-[#292827]/15 bg-[#FAF6EC]/60"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-5">
            <Badge variant="outline" mono className="mb-4">
              01 / The Problem
            </Badge>
            <h2 className="font-editorial text-3xl sm:text-4xl lg:text-5xl text-[#292827] leading-[1.08]">
              Every great event starts with a little chaos.
            </h2>
            <p className="mt-4 text-base text-[#54514C] leading-relaxed">
              Club work rarely fails from a lack of effort. It slips when tasks stay buried in
              scrolling group chats, deadlines live in people&apos;s heads, and nobody sees who is
              already stretched thin.
            </p>
            <ul className="mt-6 space-y-2.5 text-sm text-[#292827]">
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

          <div className="lg:col-span-7">
            <div ref={boardRef} className="relative grid sm:grid-cols-2 gap-4 sm:gap-5 p-4 sm:p-6 rounded-[8px] border border-dashed border-[#292827]/30 bg-[#F5EEDC]">
              {CHAOS_SLIPS.map((slip, index) => (
                <ChaosSlip
                  key={slip.id}
                  slip={slip}
                  progress={progress}
                  reach={reach}
                  className={index === 2 ? 'sm:col-span-2 sm:max-w-md sm:mx-auto' : ''}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
