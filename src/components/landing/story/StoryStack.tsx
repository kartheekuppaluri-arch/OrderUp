import { useRef, useState, type ReactNode } from 'react';
import { motion, motionValue, useInView, useMotionValueEvent, useScroll } from 'motion/react';
import { OrderTicketCard } from '@/components/shared/OrderTicketCard';
import type { DemoOrderStatus } from '@/types';
import { DURATION, EASE_PAPER, paper, useCalmMotion } from '@/utils/motion';
import { STEPS, type Story } from './storyData';
import { LaneRail, REPLIES, Reply, StoryMessage, Verdict } from './storyParts';
import { StoryProcessBar } from './StoryProcess';

/** What one beat shows. `seen` turns true once, when it is comfortably in view. */
function BeatVisual({ index, story, seen }: { index: number; story: Story; seen: boolean }) {
  const calm = useCalmMotion();

  if (index === 0) {
    return (
      <div className="space-y-3">
        <StoryMessage story={story} marked={false} />
        <div className="flex flex-col gap-2" aria-hidden="true">
          {REPLIES.slice(0, 3).map((reply, i) => (
            <motion.div
              key={reply.from}
              initial={calm ? false : { y: 14 + i * 12 }}
              animate={seen ? { y: 0 } : undefined}
              transition={{ ...paper, duration: 0.5 }}
              className={i % 2 ? 'self-end' : 'self-start'}
            >
              <Reply index={i} />
            </motion.div>
          ))}
        </div>
        <Verdict className="border-t-2 border-[#292827] pt-3" />
      </div>
    );
  }

  if (index === 1) {
    return (
      <div className="space-y-3">
        {/* Labels are there from the start, so the text never reflows; only the ink waits */}
        <div className={seen || calm ? undefined : '[&_.marker]:[animation-play-state:paused]'}>
          <StoryMessage story={story} marked />
        </div>
        <dl className="paper-slip rounded-[3px] border border-dashed border-[#292827]/70 px-4 text-sm">
          {story.fields.map(([label, value]) => (
            <div
              key={label}
              className="flex items-baseline justify-between gap-4 border-b border-dashed border-[#292827]/20 py-2.5 last:border-b-0"
            >
              <dt className="text-[#66625C]">{label}</dt>
              <dd className="text-right font-semibold text-[#292827]">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    );
  }

  const before: DemoOrderStatus = index === 4 ? 'in_progress' : 'todo';
  const after: DemoOrderStatus = index === 4 ? 'served' : index === 3 ? 'in_progress' : 'todo';
  const status = seen || calm ? after : before;
  return (
    <div>
      <LaneRail status={status} />
      <div className="mr-1 overflow-x-clip px-0.5 pb-1">
        {index === 2 ? (
          // Waits half fed, so there is a ticket even if nothing ever plays
          <motion.div
            initial={calm ? false : { clipPath: 'inset(55% -4% -10% 0%)', y: '-55%' }}
            animate={
              seen || calm ? { clipPath: 'inset(0% -4% -10% 0%)', y: '0%' } : undefined
            }
            transition={{ duration: DURATION.print * 1.3, ease: EASE_PAPER }}
          >
            <OrderTicketCard order={{ ...story.ticket, status }} />
          </motion.div>
        ) : (
          <motion.div
            initial={calm || index !== 3 ? false : { x: -28 }}
            animate={seen ? { x: 0 } : undefined}
            transition={{ duration: DURATION.print, ease: EASE_PAPER }}
          >
            <OrderTicketCard order={{ ...story.ticket, status }} justServed />
          </motion.div>
        )}
      </div>
      <span className="sr-only">{`This order is now ${['', '', 'in To Do', 'In Progress', 'Served'][index]}.`}</span>
    </div>
  );
}

function StoryBeat({
  index,
  story,
  link,
  onProgress,
}: {
  index: number;
  story: Story;
  link?: ReactNode;
  onProgress: (index: number, value: number) => void;
}) {
  const ref = useRef<HTMLLIElement>(null);
  const visualRef = useRef<HTMLDivElement>(null);
  const seen = useInView(visualRef, { once: true, amount: 0.55 });
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.32', 'end 0.32'] });
  useMotionValueEvent(scrollYProgress, 'change', (value) => onProgress(index, value));

  const { title, body } = STEPS[index];
  return (
    <li
      ref={ref}
      className="scroll-mt-[8.25rem] grid gap-4 border-b border-[#292827]/15 py-8 last:border-b-0 last:pb-0 md:grid-cols-2 md:items-center md:gap-10 lg:py-12"
    >
      <div>
        <h3 className="font-editorial text-[1.65rem] leading-[1.12] text-[#292827] sm:text-3xl">
          {title}
        </h3>
        <p className="mt-2 text-base leading-[1.6] text-[#54514C]">{body}</p>
        {link}
      </div>
      <div ref={visualRef}>
        <BeatVisual index={index} story={story} seen={seen} />
      </div>
    </li>
  );
}

interface StoryStackProps {
  story: Story;
  header: ReactNode;
  picker: ReactNode;
  renderLink: (step: number) => ReactNode;
}

/**
 * Phones, short windows and reduced motion: the same story in normal page flow. Each beat plays
 * once as it comes into view and nothing depends on an exact scroll position.
 */
export function StoryStack({ story, header, picker, renderLink }: StoryStackProps) {
  const calm = useCalmMotion();
  const listRef = useRef<HTMLOListElement>(null);
  const [step, setStep] = useState(0);
  const [fills] = useState(() => STEPS.map(() => motionValue(0)));

  const handleProgress = (index: number, value: number) => {
    fills[index].set(value);
    setStep(Math.max(0, fills.filter((fill) => fill.get() > 0).length - 1));
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8" data-story="stacked">
      {header}
      <div className="mt-5">{picker}</div>
      <div
        className="sticky top-[calc(4rem+2px+env(safe-area-inset-top))] z-20 -mx-4 mt-6 bg-[#F5EEDC] px-2 pt-1.5 sm:mx-0 sm:px-0"
      >
        <StoryProcessBar
          step={step}
          fills={fills}
          onSelect={(index) =>
            listRef.current?.children[index].scrollIntoView({ behavior: calm ? 'auto' : 'smooth' })
          }
        />
      </div>
      <ol ref={listRef}>
        {STEPS.map((item, index) => (
          <StoryBeat
            key={item.tab}
            index={index}
            story={story}
            onProgress={handleProgress}
            link={index === 1 || index === 4 ? renderLink(index) : undefined}
          />
        ))}
      </ol>
    </div>
  );
}
