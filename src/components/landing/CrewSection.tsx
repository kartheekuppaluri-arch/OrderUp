import { useRef } from 'react';
import { motion, useInView, useTransform, type MotionValue } from 'motion/react';
import { Avatar } from '@/components/shared/Avatar';
import { CrewWorkloadBar } from '@/components/shared/CrewWorkloadBar';
import { CREW_SAMPLE_ROSTER } from '@/data/landingDemoData';
import { useIsCompact } from '@/hooks/useMediaQuery';
import { useSceneProgress } from '@/hooks/useSceneProgress';
import { SectionMark } from './SectionMark';
import { TryItLink } from './TryItLink';

/** One line of the shift roster. Scrolling brings the crew in from the side until all stand in line. */
function CrewPlace({
  member,
  index,
  progress,
  reach,
}: {
  member: (typeof CREW_SAMPLE_ROSTER)[number];
  index: number;
  progress: MotionValue<number>;
  reach: number;
}) {
  const ref = useRef<HTMLLIElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.6 });
  const x = useTransform(progress, [0, 1], [(60 + index * 80) * reach, 0]);

  return (
    <motion.li
      ref={ref}
      style={{ x }}
      className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-4 border-b border-[#292827]/20 py-5 sm:grid-cols-[auto_1fr_13rem] sm:gap-x-6 lg:py-7"
    >
      <Avatar
        initials={member.initials}
        name={member.name}
        size="md"
        tone={member.activeOrders >= 4 ? 'tomato' : 'charcoal'}
      />
      <div className="min-w-0">
        <h3 className="font-editorial text-2xl leading-tight text-[#292827] lg:text-[1.75rem]">
          {member.name}
        </h3>
        <p className="mt-1 text-sm text-[#54514C] lg:text-base">
          {member.role}, on <span className="font-medium text-[#292827]">{member.currentTask}</span>
        </p>
      </div>
      <div className="max-sm:col-span-2">
        {/* Remounting replays the fill, now that someone is looking */}
        <CrewWorkloadBar
          key={String(seen)}
          activeCount={member.activeOrders}
          capacity={member.capacity}
          compact
        />
      </div>
    </motion.li>
  );
}

export function CrewSection() {
  const lineRef = useRef<HTMLUListElement>(null);
  const { progress, reach } = useSceneProgress(lineRef, ['start end', 'center 0.62']);
  const compact = useIsCompact();

  return (
    <section
      id="features"
      className="overflow-x-clip border-b border-[#292827]/15 bg-[#FAF6EC]/60 py-16 sm:py-24 lg:py-32"
    >
      <div className="page-x grid gap-x-16 gap-y-8 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <SectionMark number="04">The crew</SectionMark>
          <h2 className="font-editorial text-[clamp(2.1rem,9vw,3rem)] leading-[1.02] tracking-[-0.03em] text-[#292827] lg:text-[clamp(2.6rem,3.6vw,4rem)]">
            Everyone has a role. Everyone has an order.
          </h2>
          <p className="mt-5 max-w-md text-base leading-[1.6] text-[#54514C] lg:text-lg">
            See who is carrying too much before burnout hits. Workload stays visible across every
            project and event.
          </p>
          <TryItLink to="/app/crew">Meet the demo crew</TryItLink>
        </div>
        <ul ref={lineRef} className="border-t border-[#292827] lg:col-span-7">
          {CREW_SAMPLE_ROSTER.map((member, index) => (
            <CrewPlace
              key={member.name}
              member={member}
              index={index}
              progress={progress}
              reach={compact ? 0 : reach}
            />
          ))}
        </ul>
      </div>
    </section>
  );
}
