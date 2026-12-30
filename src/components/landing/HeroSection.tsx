import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { ArrowRight, ArrowDown, CheckCircle2, Clock } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { Badge } from '@/components/shared/Badge';
import { InkStamp } from '@/components/shared/InkStamp';
import { useIsCompact } from '@/hooks/useMediaQuery';
import { EASE_PAPER } from '@/utils/motion';
import { HERO_ROTATING_PHRASES } from '@/data/landingDemoData';

function RotatingChaosPhrase() {
  const shouldReduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (shouldReduceMotion) return;
    // Once through the list, then rest
    const interval = window.setInterval(() => {
      setIndex((prev) => {
        if (prev >= HERO_ROTATING_PHRASES.length - 1) {
          window.clearInterval(interval);
          return prev;
        }
        return prev + 1;
      });
    }, 2600);
    return () => window.clearInterval(interval);
  }, [shouldReduceMotion]);

  if (shouldReduceMotion) {
    return (
      <span className="inline-flex items-center gap-2 font-mono text-xs sm:text-sm uppercase tracking-[0.12em] text-[#C83E32] font-semibold">
        Too many orders? Deadlines everywhere?
      </span>
    );
  }

  return (
    <div
      className="inline-flex items-center gap-2.5 rounded-[4px] border border-[#292827]/20 bg-[#FAF6EC] px-3 py-1.5 min-w-[235px] max-w-full"
    >
      <span className="h-2 w-2 rounded-full bg-[#C83E32] shrink-0" aria-hidden="true" />
      <span className="font-mono text-xs sm:text-sm font-medium text-[#292827] truncate">
        {HERO_ROTATING_PHRASES[index]}
      </span>
    </div>
  );
}

export function HeroSection() {
  const shouldReduceMotion = useReducedMotion();
  const heroRef = useRef<HTMLElement>(null);
  // Scroll-linked movement is for large screens only
  const still = useIsCompact() || Boolean(shouldReduceMotion);

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });

  const visualY = useTransform(scrollYProgress, [0, 1], still ? [0, 0] : [0, 28]);
  const ticketRotate = useTransform(scrollYProgress, [0, 1], still ? [-2, -2] : [-2.5, 1.5]);

  const headlineLines = ['Your club.', 'One busy kitchen.', 'Zero missed orders.'];

  return (
    <section
      ref={heroRef}
      className="relative overflow-hidden border-b border-[#292827]/15 pt-8 pb-14 sm:pt-14 sm:pb-24 lg:pt-20 lg:pb-28"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-12 gap-12 lg:gap-8 items-center">
          {/* Left editorial copy */}
          <div className="lg:col-span-7">
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="mb-5 flex flex-wrap items-center gap-3"
            >
              <RotatingChaosPhrase />
              <span className="hidden sm:inline-block -rotate-2 bg-[#C83E32] text-[#F5EEDC] px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] border border-[#292827]">
                ORDER UP!
              </span>
            </motion.div>

            <h1 className="font-editorial text-[clamp(2.6rem,12.5vw,3.25rem)] sm:text-6xl lg:text-[4.25rem] leading-[1.03] tracking-tight text-[#292827]">
              {headlineLines.map((line, i) => (
                <motion.span
                  key={line}
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.7, delay: shouldReduceMotion ? 0 : 0.12 * (i + 1) }}
                  className={
                    i === 2 ? 'block text-[#C83E32]' : 'block'
                  }
                >
                  {line}
                </motion.span>
              ))}
            </h1>

            <motion.p
              initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: shouldReduceMotion ? 0 : 0.48 }}
              className="mt-6 text-base sm:text-lg text-[#54514C] max-w-xl leading-relaxed"
            >
              From chaotic group chats to perfectly organised events. Manage your club&apos;s
              projects, people, and deadlines without losing your mind.
            </motion.p>

            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: shouldReduceMotion ? 0 : 0.6 }}
              className="mt-7 flex flex-wrap items-center gap-3.5 max-sm:[&>a]:w-full max-sm:[&_button]:w-full"
            >
              <Link to="/app">
                <Button
                  variant="primary"
                  size="lg"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Enter the Kitchen
                </Button>
              </Link>
              <a href="#how-it-works">
                <Button
                  variant="outline"
                  size="lg"
                  rightIcon={<ArrowDown className="h-4 w-4" />}
                >
                  See how it works
                </Button>
              </a>
            </motion.div>

            <p className="mt-6 font-mono text-xs text-[#66625C]">
              Built for college tech societies, cultural clubs &amp; event crews of 5–50+.
            </p>
          </div>

          {/* Right visual composition: kitchen order rail */}
          <motion.div
            style={{ y: visualY }}
            className="lg:col-span-5 relative"
            aria-label="Visual illustration of ORDER UP kitchen order tickets"
          >
            {/* The pass: the window between kitchen and floor, where finished orders wait */}
            <div className="relative mx-auto max-w-md overflow-hidden rounded-[6px] border-2 border-[#292827] bg-[#E4D7B8] shadow-[6px_6px_0px_#292827]">
              <div className="flex items-center justify-between bg-[#292827] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#F5EEDC]">
                <span className="font-semibold">The pass</span>
                <span className="flex gap-3" aria-hidden="true">
                  <span className="h-1.5 w-7 rounded-full bg-[#E3A93B]" />
                  <span className="h-1.5 w-7 rounded-full bg-[#E3A93B]" />
                  <span className="h-1.5 w-7 rounded-full bg-[#E3A93B]" />
                </span>
              </div>
              <div
                className="halftone absolute right-0 bottom-10 h-28 w-32 text-[#292827]/15"
                aria-hidden="true"
              />

              {/* Ticket feeds down from the rail */}
              <div className="px-5 pt-1 pb-5 sm:px-7">
              <div className="mx-2 mb-4 h-1.5 rounded-b-[2px] bg-[#292827]/70" aria-hidden="true" />
              <motion.div
                style={{ rotate: ticketRotate }}
                initial={
                  shouldReduceMotion ? false : { clipPath: 'inset(0% -10px 100% -10px)', y: -26 }
                }
                animate={{
                  clipPath: 'inset(-4% -10px -10px -10px)',
                  y: 0,
                  transitionEnd: { clipPath: 'none' },
                }}
                transition={{ duration: 1.1, delay: 0.3, ease: EASE_PAPER }}
                className="paper-slip relative z-10 rounded-[3px] border border-[#292827] p-4 sm:p-5 shadow-[4px_4px_0px_#292827]"
              >
                <div className="flex items-center justify-between border-b border-dashed border-[#292827]/30 pb-3">
                  <div>
                    <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#66625C]">
                      Ticket #ORD-104
                    </span>
                    <h2 className="font-editorial text-xl text-[#292827] mt-0.5">
                      HackNight 4.0 — Main Stage
                    </h2>
                  </div>
                  <Badge variant="tomato" mono>
                    Rush
                  </Badge>
                </div>

                <ul className="mt-4 space-y-2.5 text-sm">
                  <li className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[#292827]">
                      <CheckCircle2 className="h-4 w-4 text-[#2F6F4E] shrink-0" />
                      <span className="line-through text-[#66625C]">Confirm auditorium AV</span>
                    </span>
                    <InkStamp size="sm" rotate={-5} land whenVisible>
                      Served
                    </InkStamp>
                  </li>
                  <li className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[#292827] font-medium">
                      <Clock className="h-4 w-4 text-[#C83E32] shrink-0" />
                      <span>Publish registration portal</span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-[#B03227]">IN PROGRESS</span>
                  </li>
                  <li className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[#292827]">
                      <span className="h-4 w-4 rounded-full border border-[#292827]/40 shrink-0" />
                      <span>Print 120 crew badges</span>
                    </span>
                    <span className="font-mono text-[11px] text-[#66625C]">FRI 4 PM</span>
                  </li>
                </ul>

                <div className="mt-4 pt-3 border-t border-dashed border-[#292827]/25 flex items-center justify-between font-mono text-[11px] text-[#54514C]">
                  <span>CREW: ANANYA, RAHUL, MEERA</span>
                  <span className="font-semibold text-[#292827]">3 ORDERS</span>
                </div>
              </motion.div>

              </div>

              {/* The counter ledge */}
              <div className="relative border-t-2 border-[#292827] bg-[#FAF6EC] px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#292827]">
                    IN THE KITCHEN
                  </span>
                  <span className="font-mono text-[11px] text-[#B03227] font-semibold">
                    VIT TECH COLLECTIVE
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#54514C]">
                  Every order tracked. Every chef accounted for.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
