import { useRef } from 'react';
import { motion, useInView, useTransform, type MotionValue } from 'motion/react';
import { Avatar } from '@/components/shared/Avatar';
import { Badge } from '@/components/shared/Badge';
import { Card } from '@/components/shared/Card';
import { TryItLink } from './TryItLink';
import { CrewWorkloadBar } from '@/components/shared/CrewWorkloadBar';
import { CREW_SAMPLE_ROSTER } from '@/data/landingDemoData';
import { useIsCompact } from '@/hooks/useMediaQuery';
import { useSceneProgress } from '@/hooks/useSceneProgress';

/** Scrolling down brings the crew in from the side until everyone stands in line. */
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
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.6 });
  const x = useTransform(progress, [0, 1], [(60 + index * 95) * reach, 0]);
  const isBusy = member.activeOrders >= 4;

  return (
    <motion.div ref={ref} style={{ x }}>
      <Card variant="editorial" className="p-5 h-full flex flex-col justify-between">
        <div>
          <div className="flex items-start justify-between gap-2">
            <Avatar
              initials={member.initials}
              name={member.name}
              size="md"
              tone={isBusy ? 'tomato' : 'charcoal'}
            />
            <Badge variant={isBusy ? 'tomato' : 'herb'} mono>
              {member.status}
            </Badge>
          </div>

          <h3 className="mt-4 text-base font-semibold text-[#292827]">{member.name}</h3>
          <p className="text-xs font-medium text-[#66625C]">{member.role}</p>

          <p className="mt-3 text-xs text-[#54514C] leading-relaxed">
            On the line:{' '}
            <span className="text-[#292827] font-medium">{member.currentTask}</span>
          </p>
        </div>

        <div className="mt-5 pt-3 border-t border-dashed border-[#292827]/20">
          {/* Remounting replays the fill, now that someone is looking */}
          <CrewWorkloadBar
            key={String(seen)}
            activeCount={member.activeOrders}
            capacity={member.capacity}
            compact
          />
        </div>
      </Card>
    </motion.div>
  );
}

export function CrewSection() {
  const lineRef = useRef<HTMLDivElement>(null);
  const { progress, reach } = useSceneProgress(lineRef, ['start end', 'center 0.62']);
  // Stacked cards have no line to fall into
  const compact = useIsCompact();

  return (
    <section
      id="features"
      className="overflow-x-clip py-16 sm:py-24 border-b border-[#292827]/15 bg-[#FAF6EC]/60"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <Badge variant="outline" mono className="mb-4">
              04 / The Crew
            </Badge>
            <h2 className="font-editorial text-3xl sm:text-4xl lg:text-5xl text-[#292827] leading-[1.06]">
              Everyone has a role. Everyone has an order.
            </h2>
          </div>
          <div className="max-w-md">
            <p className="text-sm sm:text-base text-[#54514C] leading-[1.6]">
              See who is carrying too much before burnout hits. Workload stays visible across every
              project and event.
            </p>
            <TryItLink to="/app/crew">Meet the demo crew</TryItLink>
          </div>
        </div>

        <div ref={lineRef} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {CREW_SAMPLE_ROSTER.map((member, index) => (
            <CrewPlace
              key={member.name}
              member={member}
              index={index}
              progress={progress}
              reach={compact ? 0 : reach}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
