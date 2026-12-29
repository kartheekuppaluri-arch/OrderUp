import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { ArrowRight, ArrowDown, CheckCircle2, Clock } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { Badge } from '@/components/shared/Badge';
import { HERO_ROTATING_PHRASES } from '@/data/landingDemoData';

function RotatingChaosPhrase() {
  const shouldReduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (shouldReduceMotion) return;
    const interval = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % HERO_ROTATING_PHRASES.length);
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
      className="inline-flex items-center gap-2.5 rounded-[4px] border border-[#292827]/20 bg-[#FAF6EC] px-3 py-1.5 min-w-[235px]"
      aria-live="polite"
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

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });

  const visualY = useTransform(scrollYProgress, [0, 1], shouldReduceMotion ? [0, 0] : [0, 36]);
  const ticketRotate = useTransform(scrollYProgress, [0, 1], shouldReduceMotion ? [-3, -3] : [-3, 2]);

  const headlineLines = ['Your club.', 'One busy kitchen.', 'Zero missed orders.'];

  return (
    <section
      ref={heroRef}
      className="relative overflow-hidden border-b border-[#292827]/15 pt-10 pb-16 sm:pt-14 sm:pb-24 lg:pt-20 lg:pb-28"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-12 gap-12 lg:gap-8 items-center">
          {/* Left editorial copy */}
          <div className="lg:col-span-7">
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="mb-5 flex flex-wrap items-center gap-3"
            >
              <RotatingChaosPhrase />
              <span className="hidden sm:inline-block -rotate-2 bg-[#C83E32] text-[#F5EEDC] px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] border border-[#292827]">
                ORDER UP!
              </span>
            </motion.div>

            <h1 className="font-editorial text-5xl sm:text-6xl lg:text-[4.25rem] leading-[1.03] tracking-tight text-[#292827]">
              {headlineLines.map((line, i) => (
                <motion.span
                  key={line}
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: shouldReduceMotion ? 0 : 0.08 * (i + 1) }}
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
              transition={{ duration: 0.45, delay: shouldReduceMotion ? 0 : 0.32 }}
              className="mt-6 text-base sm:text-lg text-[#54514C] max-w-xl leading-relaxed"
            >
              From chaotic group chats to perfectly organised events. Manage your club&apos;s
              projects, people, and deadlines without losing your mind.
            </motion.p>

            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: shouldReduceMotion ? 0 : 0.42 }}
              className="mt-8 flex flex-wrap items-center gap-3.5"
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

            <p className="mt-6 font-mono text-xs text-[#76726C]">
              Built for college tech societies, cultural clubs &amp; event crews of 5–50+.
            </p>
          </div>

          {/* Right visual composition: kitchen order rail */}
          <motion.div
            style={{ y: visualY }}
            className="lg:col-span-5 relative"
            aria-label="Visual illustration of ORDER UP kitchen order tickets"
          >
            <div className="relative mx-auto max-w-md">
              {/* Kitchen rail bar */}
              <div className="h-3 w-full rounded-[2px] bg-[#292827] border border-[#292827] mb-3 flex items-center justify-around px-4">
                <span className="h-1.5 w-8 rounded-full bg-[#F5EEDC]/40" />
                <span className="h-1.5 w-8 rounded-full bg-[#F5EEDC]/40" />
                <span className="h-1.5 w-8 rounded-full bg-[#F5EEDC]/40" />
              </div>

              {/* Main tilted order ticket */}
              <motion.div
                style={{ rotate: ticketRotate }}
                initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.2 }}
                className="relative z-10 rounded-[3px] border-2 border-[#292827] bg-[#FAF6EC] p-5 shadow-[6px_6px_0px_#292827]"
              >
                <div className="flex items-center justify-between border-b border-dashed border-[#292827]/30 pb-3">
                  <div>
                    <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#76726C]">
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
                      <span className="line-through text-[#76726C]">Confirm auditorium AV</span>
                    </span>
                    <span className="font-mono text-[11px] text-[#2F6F4E]">SERVED</span>
                  </li>
                  <li className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[#292827] font-medium">
                      <Clock className="h-4 w-4 text-[#C83E32] shrink-0" />
                      <span>Publish registration portal</span>
                    </span>
                    <span className="font-mono text-[11px] text-[#C83E32]">IN PROGRESS</span>
                  </li>
                  <li className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[#292827]">
                      <span className="h-4 w-4 rounded-full border border-[#292827]/40 shrink-0" />
                      <span>Print 120 crew badges</span>
                    </span>
                    <span className="font-mono text-[11px] text-[#76726C]">FRI 4 PM</span>
                  </li>
                </ul>

                <div className="mt-4 pt-3 border-t border-dashed border-[#292827]/25 flex items-center justify-between font-mono text-[11px] text-[#54514C]">
                  <span>CREW: ANANYA, RAHUL, MEERA</span>
                  <span className="font-semibold text-[#292827]">3 ORDERS</span>
                </div>
              </motion.div>

              {/* Secondary offset slip behind */}
              <div className="mt-4 ml-6 sm:ml-10 rounded-[3px] border border-[#292827] bg-[#EAE0C8] px-4 py-3 shadow-[3px_3px_0px_#292827] rotate-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#292827]">
                    IN THE KITCHEN
                  </span>
                  <span className="font-mono text-[11px] text-[#C83E32] font-semibold">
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
