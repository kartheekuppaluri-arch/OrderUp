import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useTransform } from 'motion/react';
import { ArrowDown, ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import { Badge } from '@/components/shared/Badge';
import { Button } from '@/components/shared/Button';
import { InkStamp } from '@/components/shared/InkStamp';
import { HERO_ROTATING_PHRASES } from '@/data/landingDemoData';
import { useSceneProgress } from '@/hooks/useSceneProgress';
import { EASE_PAPER, paper } from '@/utils/motion';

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

  return (
    <p className="flex items-center gap-3 text-base font-medium text-[#54514C]">
      <span className="h-2 w-2 shrink-0 rounded-full bg-[#C83E32]" aria-hidden="true" />
      <motion.span key={index} initial={index ? { y: 6 } : false} animate={{ y: 0 }} transition={paper}>
        {HERO_ROTATING_PHRASES[index]}
      </motion.span>
    </p>
  );
}

const HEADLINE = ['Your club.', 'One busy kitchen.', 'Zero missed orders.'];

export function HeroSection() {
  const shouldReduceMotion = useReducedMotion();
  const heroRef = useRef<HTMLElement>(null);
  const { progress, reach } = useSceneProgress(heroRef, ['start start', 'end start']);

  // Paper hanging from the rail sways a little as the page is pushed past it
  const ticketSway = useTransform(progress, [0, 1], [-2, -2 + 3.5 * reach]);
  const dateSway = useTransform(progress, [0, 1], [3, 3 - 5 * reach]);
  const codeSway = useTransform(progress, [0, 1], [-4, -4 + 6 * reach]);
  const feed = (delay: number) => ({
    initial: shouldReduceMotion ? false : { clipPath: 'inset(0% -10px 100% -10px)', y: -30 },
    animate: {
      clipPath: 'inset(-4% -10px -10px -10px)',
      y: 0,
      transitionEnd: { clipPath: 'none' },
    },
    transition: { duration: 1.1, delay, ease: EASE_PAPER },
  });

  return (
    <section
      ref={heroRef}
      className="relative overflow-hidden border-b border-[#292827]/15"
    >
      <div className="page-x grid items-center gap-x-10 lg:min-h-[clamp(36rem,calc(100svh-7.4rem),56rem)] lg:grid-cols-12 xl:gap-x-14">
        <div className="pt-10 sm:pt-16 lg:col-span-7 lg:py-16">
          <RotatingChaosPhrase />
          <h1 className="mt-5 font-editorial text-[clamp(2.1rem,11.4vw,4.75rem)] leading-[0.98] tracking-[-0.035em] text-[#292827] lg:mt-7 lg:text-[clamp(4.2rem,6.6vw,8.25rem)]">
            {HEADLINE.map((line, i) => (
              <motion.span
                key={line}
                initial={shouldReduceMotion ? false : { y: 18 }}
                animate={{ y: 0 }}
                transition={{ duration: 0.7, delay: 0.08 * i, ease: EASE_PAPER }}
                className={i === 2 ? 'block text-[#C83E32] italic' : 'block'}
              >
                {line}
              </motion.span>
            ))}
          </h1>
          <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-[#54514C] lg:mt-8 lg:text-xl lg:leading-relaxed">
            From chaotic group chats to perfectly organised events. Plan the work, the crew, the date,
            the venue and the registrations in one place.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3.5 max-sm:[&_button]:w-full max-sm:[&>a]:w-full">
            <Link to="/app">
              <Button variant="primary" size="lg" rightIcon={<ArrowRight className="h-4 w-4" />}>
                Enter the Kitchen
              </Button>
            </Link>
            <a href="#how-it-works">
              <Button variant="outline" size="lg" rightIcon={<ArrowDown className="h-4 w-4" />}>
                See how it works
              </Button>
            </a>
          </div>
          <p className="mt-6 text-sm text-[#66625C]">
            For college tech societies, cultural clubs and event crews of 5 to 50.
          </p>
        </div>

        {/* The pass: everything one event needs, hanging from the rail that runs in off the page */}
        <div
          className="relative self-start pt-12 pb-12 sm:pb-16 lg:col-span-5 lg:pt-0"
          role="img"
          aria-label="Three slips on a kitchen order rail: a ticket for HackNight 4.0, a public holiday to plan around, and a sign-up QR code"
        >
          <div
            className="bleed-right relative z-20 h-3 bg-[#292827] shadow-[0_3px_0_rgb(41_40_39/0.18)] max-lg:ml-[calc(var(--edge)*-1)]"
            aria-hidden="true"
          />
          <motion.div {...feed(0.2)} style={{ rotate: ticketSway }} className="relative z-10 origin-top">
            <div className="paper-slip -mt-1 rounded-b-[3px] border border-[#292827] p-5 pt-7 shadow-[5px_5px_0px_#292827] sm:p-7 sm:pt-9 xl:p-9 xl:pt-12">
              <div className="flex items-start justify-between gap-3 border-b border-dashed border-[#292827]/30 pb-4">
                <div>
                  <span className="font-mono text-xs text-[#66625C]">ORD-104</span>
                  <p className="mt-1 font-editorial text-2xl leading-tight text-[#292827] sm:text-[1.75rem]">
                    HackNight 4.0, Main Stage
                  </p>
                </div>
                <Badge variant="tomato" mono>
                  Rush
                </Badge>
              </div>
              <ul className="mt-5 space-y-3.5 text-[15px] text-[#292827] sm:text-base xl:mt-7 xl:space-y-5 xl:text-lg">
                <li className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-[#2F6F4E]" />
                    <span className="text-[#66625C] line-through">Confirm auditorium AV</span>
                  </span>
                  <InkStamp size="sm" rotate={-5} land whenVisible>
                    Served
                  </InkStamp>
                </li>
                <li className="flex items-center justify-between gap-2 font-medium">
                  <span className="flex items-center gap-2.5">
                    <Clock className="h-4.5 w-4.5 shrink-0 text-[#C83E32]" />
                    Publish sign-up page
                  </span>
                  <span className="shrink-0 font-mono text-xs text-[#B03227]">Cooking</span>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2.5">
                    <span className="h-4.5 w-4.5 shrink-0 rounded-full border border-[#292827]/40" />
                    Print 120 crew badges
                  </span>
                  <span className="shrink-0 font-mono text-xs text-[#66625C]">Fri 4 PM</span>
                </li>
              </ul>
              <p className="mt-5 border-t border-dashed border-[#292827]/25 pt-4 text-sm text-[#54514C]">
                Ananya, Rahul and Meera are on it.
              </p>
            </div>
          </motion.div>

          <div className="relative z-10 mt-5 flex items-start gap-4 sm:gap-6 lg:-mt-3 lg:pl-[8%] xl:mt-1">
            <motion.div {...feed(0.65)} style={{ rotate: dateSway }} className="min-w-0 flex-1 origin-top lg:mt-9 xl:max-w-80">
              <div className="paper-slip border border-[#292827] shadow-[4px_4px_0px_#292827]">
                <p className="bg-[#C83E32] px-4 py-1.5 text-sm font-semibold text-[#FAF6EC]">January</p>
                <div className="flex items-center gap-3.5 px-4 py-3">
                  <span className="font-editorial text-5xl leading-none text-[#292827]">15</span>
                  <p className="text-sm leading-snug text-[#54514C]">
                    <span className="block font-semibold text-[#292827]">Pongal</span>
                    Plan around it
                  </p>
                </div>
              </div>
            </motion.div>
            <motion.div {...feed(0.85)} style={{ rotate: codeSway }} className="w-[42%] max-w-44 origin-top lg:-mt-1 xl:ml-auto xl:max-w-52">
              <div className="border border-[#292827] bg-[#FAF6EC] p-3 text-center shadow-[4px_4px_0px_#292827] sm:p-4">
                <img src="/landing/sample-qr.svg" alt="" width={160} height={160} className="h-auto w-full" />
                <p className="mt-2.5 text-sm font-semibold text-[#292827]">Scan to register</p>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}
