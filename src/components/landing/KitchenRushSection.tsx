import { useEffect, useRef, useState } from 'react';
import { animate, motion, useInView, useReducedMotion } from 'motion/react';
import { AlertTriangle, CalendarClock, CheckCircle2, Flame } from 'lucide-react';
import { Badge } from '@/components/shared/Badge';

const TARGET_READINESS = 78;

export function KitchenRushSection() {
  const shouldReduceMotion = useReducedMotion();
  const cardRef = useRef<HTMLDivElement>(null);
  const isInView = useInView(cardRef, { once: true, amount: 0.4 });
  const [displayScore, setDisplayScore] = useState(shouldReduceMotion ? TARGET_READINESS : 0);

  useEffect(() => {
    if (shouldReduceMotion) {
      setDisplayScore(TARGET_READINESS);
      return;
    }
    if (!isInView) return;

    const controls = animate(0, TARGET_READINESS, {
      duration: 0.9,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplayScore(Math.round(latest)),
    });

    return () => controls.stop();
  }, [isInView, shouldReduceMotion]);

  return (
    <section
      id="kitchen-rush"
      className="py-16 sm:py-24 bg-[#292827] text-[#F5EEDC] border-b border-[#292827]"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-3 mb-4">
              <span className="-rotate-2 inline-block bg-[#C83E32] text-[#F5EEDC] px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.15em]">
                IN THE KITCHEN
              </span>
              <span className="font-mono text-xs uppercase tracking-[0.14em] text-[#F5EEDC]/65">
                04 / Kitchen Rush
              </span>
            </div>

            <h2 className="font-editorial text-3xl sm:text-4xl lg:text-5xl text-[#F5EEDC] leading-[1.06]">
              Before the big day, know where you stand.
            </h2>

            <p className="mt-4 text-base text-[#F5EEDC]/80 leading-[1.6] max-w-xl">
              Kitchen Rush turns your real orders, owners, and deadlines into an explainable
              readiness check—so club leads never walk into event morning guessing what is left.
            </p>

            <div className="mt-7 grid sm:grid-cols-2 gap-3.5 text-sm">
              <div className="rounded-[6px] border border-[#F5EEDC]/15 bg-[#343230] p-4">
                <p className="font-semibold text-[#F5EEDC]">Clear blockers</p>
                <p className="mt-1 text-xs text-[#F5EEDC]/70 leading-relaxed">
                  Spot unassigned orders and overdue deliverables before they cascade.
                </p>
              </div>
              <div className="rounded-[6px] border border-[#F5EEDC]/15 bg-[#343230] p-4">
                <p className="font-semibold text-[#F5EEDC]">Explainable score</p>
                <p className="mt-1 text-xs text-[#F5EEDC]/70 leading-relaxed">
                  Every readiness indicator traces directly back to actual tasks on your board.
                </p>
              </div>
            </div>
          </div>

          {/* Readiness visual card aligned to kicker baseline */}
          <motion.div
            ref={cardRef}
            initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6"
          >
            <div className="rounded-[8px] border border-[#F5EEDC]/25 bg-[#FAF6EC] text-[#292827] p-6 sm:p-7 shadow-[6px_6px_0px_#C83E32]">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-dashed border-[#292827]/25">
                <div className="flex items-center gap-2">
                  <Flame className="h-4 w-4 text-[#C83E32]" aria-hidden="true" />
                  <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#292827]">
                    Illustrative Readiness Check
                  </span>
                </div>
                <Badge variant="outline" mono>
                  Sample Scenario
                </Badge>
              </div>

              <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#76726C]">
                    TechFest &apos;26 — 48h to Kickoff
                  </p>
                  <p className="mt-1 font-editorial text-4xl sm:text-5xl text-[#292827] tabular-nums">
                    {displayScore}
                    <span className="text-2xl text-[#76726C]">%</span>
                  </p>
                </div>
                <motion.div
                  animate={
                    shouldReduceMotion
                      ? undefined
                      : { opacity: [1, 0.72, 1] }
                  }
                  transition={
                    shouldReduceMotion
                      ? undefined
                      : { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }
                  }
                >
                  <Badge variant="mustard" mono>
                    2 Items Need Attention
                  </Badge>
                </motion.div>
              </div>

              <div className="mt-4 h-2.5 w-full rounded-full bg-[#EAE0C8] overflow-hidden">
                <motion.div
                  className="h-full rounded-full bg-[#C83E32]"
                  initial={{ width: shouldReduceMotion ? `${TARGET_READINESS}%` : '0%' }}
                  animate={
                    isInView || shouldReduceMotion
                      ? { width: `${TARGET_READINESS}%` }
                      : { width: '0%' }
                  }
                  transition={{ duration: shouldReduceMotion ? 0 : 0.9, ease: [0.22, 1, 0.36, 1] }}
                />
              </div>

              <div className="mt-7 grid grid-cols-2 gap-3.5 text-xs">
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

              <div className="mt-5 rounded-[6px] border border-[#C83E32]/30 bg-[#F7E1DE]/70 px-4 py-3 flex items-start gap-2.5 text-xs text-[#292827]">
                <AlertTriangle className="h-4 w-4 text-[#C83E32] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong>Attention:</strong> &ldquo;Confirm backup mic battery pack&rdquo; has no
                  assigned chef yet.
                </span>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
