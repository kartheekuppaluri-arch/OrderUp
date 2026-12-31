import { useRef } from 'react';
import { motion, useInView, useReducedMotion, useTransform } from 'motion/react';
import { AlertTriangle, CalendarClock, CheckCircle2, Flame } from 'lucide-react';
import { ScrollWords } from './ScrollWords';
import { SectionMark } from './SectionMark';
import { TryItLink } from './TryItLink';
import { Badge } from '@/components/shared/Badge';
import { CountUp } from '@/components/shared/CountUp';
import { ProgressBar } from '@/components/shared/ProgressBar';
import { useSceneProgress } from '@/hooks/useSceneProgress';

const TARGET_READINESS = 78;

export function KitchenRushSection() {
  const shouldReduceMotion = useReducedMotion();
  const cardRef = useRef<HTMLDivElement>(null);
  const isInView = useInView(cardRef, { once: true, amount: 0.4 });

  // The kitchen doors open: the dark room widens to the full page as it is reached
  const doorRef = useRef<HTMLElement>(null);
  const { progress, reach } = useSceneProgress(doorRef, ['start end', 'start 0.3']);
  const clipPath = useTransform(
    progress,
    [0, 1],
    [`inset(0% ${7 * reach}% 0% ${7 * reach}%)`, 'inset(0% 0% 0% 0%)'],
  );

  return (
    <motion.section
      ref={doorRef}
      style={reach ? { clipPath } : undefined}
      id="kitchen-rush"
      className="py-16 sm:py-24 lg:py-32 bg-[#292827] text-[#F5EEDC] border-b border-[#292827]"
    >
      <div className="page-x">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-x-16">
          <div className="lg:order-2 lg:col-span-5">
            <SectionMark number="06" onDark>
              Kitchen rush
            </SectionMark>

            <h2 className="font-editorial text-[clamp(2.1rem,9vw,3rem)] leading-[1.02] tracking-[-0.03em] text-[#F5EEDC] lg:text-[clamp(2.6rem,3.6vw,4rem)]">
              <ScrollWords>Before the big day, know where you stand.</ScrollWords>
            </h2>

            <p className="mt-5 text-base text-[#F5EEDC]/80 leading-[1.6] max-w-xl lg:text-lg">
              Kitchen Rush turns your real orders, owners, and deadlines into an explainable
              readiness check, so club leads never walk into event morning guessing what is left.
            </p>

            <div className="mt-7 grid gap-x-8 gap-y-5 border-t border-[#F5EEDC]/20 pt-6 text-base sm:grid-cols-2">
              <div>
                <p className="font-semibold text-[#F5EEDC]">Clear blockers</p>
                <p className="mt-1 text-sm text-[#F5EEDC]/75 leading-relaxed">
                  Spot unassigned orders and overdue deliverables before they cascade.
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#F5EEDC]">Explainable score</p>
                <p className="mt-1 text-sm text-[#F5EEDC]/75 leading-relaxed">
                  Every readiness indicator traces directly back to actual tasks on your board.
                </p>
              </div>
            </div>
            <div className="mt-4">
              <TryItLink to="/app/intelligence" onDark>
                See how the demo event scores
              </TryItLink>
            </div>
          </div>

          {/* Readiness card: leads on large screens, so this spread mirrors the ones before it */}
          <div ref={cardRef} className="lg:order-1 lg:col-span-7">
            <div className="rounded-[8px] border border-[#F5EEDC]/25 bg-[#FAF6EC] text-[#292827] p-4 sm:p-7 shadow-[6px_6px_0px_#C83E32] lg:p-10">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-dashed border-[#292827]/25">
                <div className="flex items-center gap-2">
                  <Flame className="h-4 w-4 text-[#C83E32]" aria-hidden="true" />
                  <span className="text-sm font-semibold text-[#292827]">
                    Sample readiness check
                  </span>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="mb-3 text-sm text-[#66625C]">
                    TechFest &apos;26, 48h to kickoff
                  </p>
                  <p className="mt-1 font-editorial text-6xl leading-none text-[#292827] tabular-nums lg:text-8xl">
                    <CountUp value={TARGET_READINESS} start={isInView} />
                    <span className="text-3xl text-[#66625C]">%</span>
                  </p>
                </div>
                <Badge variant="mustard" mono>
                  2 Items Need Attention
                </Badge>
              </div>

              <ProgressBar
                value={isInView || shouldReduceMotion ? TARGET_READINESS : 0}
                className="mt-4"
                barClassName="bg-[#C48A1E]"
              />

              <div className="mt-7 grid grid-cols-2 gap-2.5 sm:gap-3.5 text-sm">
                <div className="rounded-[6px] border border-[#292827]/15 bg-[#F5EEDC] p-3.5">
                  <div className="flex items-center gap-1.5 text-[#2F6F4E] font-semibold">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>14 Orders Served</span>
                  </div>
                  <p className="mt-1 text-[#54514C]">Stage, speakers &amp; passes locked</p>
                </div>

                <div className="rounded-[6px] border border-[#292827]/15 bg-[#F5EEDC] p-3.5">
                  <div className="flex items-center gap-1.5 text-[#292827] font-semibold">
                    <CalendarClock className="h-3.5 w-3.5 text-[#C48A1E]" aria-hidden="true" />
                    <span>4 Outstanding</span>
                  </div>
                  <p className="mt-1 text-[#54514C]">Due within next 36 hours</p>
                </div>
              </div>

              <div className="mt-5 rounded-[6px] border border-[#C83E32]/30 bg-[#F7E1DE]/70 px-4 py-3 flex items-start gap-2.5 text-sm text-[#292827]">
                <AlertTriangle className="h-4 w-4 text-[#C83E32] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong>Attention:</strong> &ldquo;Confirm backup mic battery pack&rdquo; has no
                  assigned chef yet.
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </motion.section>
  );
}
