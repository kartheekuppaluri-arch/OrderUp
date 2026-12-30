import { useRef, useState, type ReactNode } from 'react';
import {
  motion,
  motionValue,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from 'motion/react';
import { OrderTicketCard } from '@/components/shared/OrderTicketCard';
import { INITIAL_PREVIEW_ORDERS } from '@/data/landingDemoData';
import type { DemoOrderStatus } from '@/types';
import { cn } from '@/utils/cn';
import { LANES, REST_AT, STAMP_AT, STEPS, stepAt, stepFill, type Story } from './storyData';
import { LaneRail, REPLIES, Reply, StoryMessage, Verdict } from './storyParts';
import { StoryProcessList } from './StoryProcess';

/** Tailwind's h-16: the bar the scene pins under. */
const NAV_HEIGHT = 64;

/** Each reply drifts in and is swept away at its own speed. */
function DriftingReply({
  index,
  arriving,
  progress,
}: {
  index: number;
  arriving: MotionValue<number>;
  progress: MotionValue<number>;
}) {
  const y = useTransform(arriving, [0.35, 1], [36 + index * 34, 0]);
  const start = 0.07 + (REPLIES.length - index) * 0.012;
  const x = useTransform(progress, [start, start + 0.09], [0, index % 2 ? 90 : -90]);
  const opacity = useTransform(progress, [start, start + 0.08], [1, 0]);
  return (
    <motion.div style={{ y, x, opacity }} className={index % 2 ? 'self-end' : 'self-start'}>
      <Reply index={index} />
    </motion.div>
  );
}

/** A line of the draft, written as the visitor scrolls. */
function DraftLine({
  index,
  field: [label, value],
  progress,
}: {
  index: number;
  field: Story['fields'][number];
  progress: MotionValue<number>;
}) {
  const start = 0.215 + index * 0.024;
  const clipPath = useTransform(
    progress,
    [start, start + 0.035],
    ['inset(0% 100% 0% 0%)', 'inset(0% 0% 0% 0%)'],
  );
  return (
    <div className="flex flex-1 items-center justify-between gap-6 border-b border-dashed border-[#292827]/20 last:border-b-0">
      <span className="text-sm text-[#66625C]">{label}</span>
      <motion.span
        style={{ clipPath }}
        className="text-right font-editorial text-xl leading-tight text-[#292827]"
      >
        {value}
      </motion.span>
    </div>
  );
}

function Stage({
  story,
  step,
  stamped,
  arriving,
  progress,
}: {
  story: Story;
  step: number;
  stamped: boolean;
  arriving: MotionValue<number>;
  progress: MotionValue<number>;
}) {
  const verdictOpacity = useTransform(progress, [0.1, 0.16], [1, 0]);

  // The draft arrives, then is fed upwards into the printer
  const draftOpacity = useTransform(progress, [0.17, 0.205, 0.385, 0.42], [0, 1, 1, 0]);
  const draftY = useTransform(progress, [0.17, 0.215, 0.375, 0.42], [28, 0, 0, -36]);

  const boardOpacity = useTransform(progress, [0.39, 0.43], [0, 1]);
  // Bottom edge first, out from behind the rail
  const feed = useTransform(
    progress,
    [0.425, 0.53],
    ['inset(100% -4% -10% -4%)', 'inset(0% -4% -10% -4%)'],
  );
  const feedY = useTransform(progress, [0.425, 0.53], ['-100%', '0%']);

  // One lane is just over half a ticket's width; it leans a little while it is being pushed
  const x = useTransform(
    progress,
    [0.59, 0.67, 0.78, 0.86],
    ['0%', '58.7%', '58.7%', '117.4%'],
  );
  const rotate = useTransform(
    progress,
    [0.59, 0.63, 0.67, 0.78, 0.82, 0.86],
    [0, -2.2, 0, 0, -2.2, 0],
  );

  const lane: DemoOrderStatus = step >= 4 ? 'served' : step === 3 ? 'in_progress' : 'todo';
  const status: DemoOrderStatus = stamped ? 'served' : step >= 3 ? 'in_progress' : 'todo';

  return (
    <div
      className="flex h-full flex-col rounded-[6px] border-2 border-[#292827] bg-[#FAF6EC] p-5 shadow-[6px_6px_0px_#292827] xl:p-6"
      aria-hidden="true"
    >
      <StoryMessage story={story} marked={step > 0} />

      <div className="relative mt-4 min-h-0 flex-1">
        {/* 1. Buried */}
        <div className="absolute inset-0 flex flex-col justify-between">
          <div className="flex flex-1 flex-col justify-evenly">
            {REPLIES.map((reply, index) => (
              <DriftingReply
                key={reply.from}
                index={index}
                arriving={arriving}
                progress={progress}
              />
            ))}
          </div>
          <motion.div
            style={{ opacity: verdictOpacity }}
            className="mt-3 flex items-end justify-between gap-4 border-t-2 border-[#292827] pt-3.5"
          >
            <Verdict />
            <span className="shrink-0 pb-1 font-mono text-[11px] text-[#66625C]">
              43 unread below
            </span>
          </motion.div>
        </div>

        {/* 2. Drafted */}
        <motion.div
          style={{ opacity: draftOpacity, y: draftY }}
          className="paper-slip absolute inset-0 flex flex-col rounded-[3px] border border-dashed border-[#292827]/70 px-5 py-2"
        >
          <div className="flex items-center justify-between border-b border-[#292827] py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em]">
            <span className="text-[#292827]">Draft order</span>
            <span className="text-[#B03227]">Waiting for your OK</span>
          </div>
          {story.fields.map((field, index) => (
            <DraftLine key={field[0]} index={index} field={field} progress={progress} />
          ))}
        </motion.div>

        {/* 3 to 5. Printed, pushed along the rail, stamped */}
        <motion.div style={{ opacity: boardOpacity }} className="absolute inset-0 flex flex-col">
          <LaneRail status={lane} />
          <div className="relative min-h-0 flex-1">
            <div className="grid h-full grid-cols-3 gap-2">
              {LANES.map((item) => (
                <div
                  key={item.status}
                  className={cn(
                    'flex flex-col gap-2 overflow-hidden rounded-b-[4px] p-2 pt-[10rem] transition-colors duration-300',
                    item.status === lane ? 'bg-[#EAE0C8]' : 'bg-[#EAE0C8]/45',
                  )}
                >
                  {INITIAL_PREVIEW_ORDERS.filter((order) => order.status === item.status).map(
                    (order, index) => (
                      <div
                        key={order.id}
                        className={cn(
                          'rounded-[3px] border border-[#292827]/25 bg-[#FAF6EC] px-2.5 py-2',
                          index > 0 && 'hidden [@media(min-height:760px)]:block',
                        )}
                      >
                        <p className="font-mono text-[10px] text-[#66625C]">{order.ticketCode}</p>
                        <p className="mt-0.5 truncate text-xs text-[#54514C]">{order.title}</p>
                      </div>
                    ),
                  )}
                </div>
              ))}
            </div>
            <motion.div style={{ x, rotate }} className="absolute top-0 left-0 w-[46%] origin-top">
              <motion.div style={{ clipPath: feed, y: feedY }}>
                <OrderTicketCard order={{ ...story.ticket, status }} justServed />
              </motion.div>
            </motion.div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

interface StorySceneProps {
  story: Story;
  header: ReactNode;
  picker: ReactNode;
  renderLink: (step: number) => ReactNode;
}

/**
 * Large screens: the scene pins under the navigation while one order travels from chat to served.
 * Plain `position: sticky` in a tall track, so scrolling itself is never touched.
 */
export function StoryScene({ story, header, picker, renderLink }: StorySceneProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [stamped, setStamped] = useState(false);
  const [fills] = useState(() => STEPS.map(() => motionValue(0)));

  const { scrollYProgress: arriving } = useScroll({
    target: trackRef,
    offset: ['start end', `start ${NAV_HEIGHT}px`],
  });
  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: [`start ${NAV_HEIGHT}px`, 'end end'],
  });
  // Softens the notches of a mouse wheel
  const progress = useSpring(scrollYProgress, {
    stiffness: 170,
    damping: 30,
    restDelta: 0.0005,
    skipInitialAnimation: true,
  });

  useMotionValueEvent(progress, 'change', (value) => {
    fills.forEach((fill, index) => fill.set(stepFill(value, index)));
    setStep(stepAt(value));
    setStamped(value >= STAMP_AT);
  });

  const goToStep = (index: number) => {
    const track = trackRef.current;
    if (!track) return;
    const pinnedAt = track.getBoundingClientRect().top + window.scrollY - NAV_HEIGHT;
    const travel = track.offsetHeight - (window.innerHeight - NAV_HEIGHT);
    window.scrollTo({ top: pinnedAt + travel * REST_AT[index], behavior: 'smooth' });
  };

  return (
    <div ref={trackRef} className="relative h-[370vh]" data-story="pinned">
      <div className="sticky top-16 h-[calc(100dvh-4rem)] overflow-clip">
        <div className="mx-auto grid h-full max-w-6xl grid-cols-12 grid-rows-[minmax(0,1fr)] items-center gap-10 px-8 py-4 xl:gap-14">
          <div className="col-span-5 flex h-full max-h-[36rem] flex-col justify-between gap-3">
            {header}
            <StoryProcessList step={step} fills={fills} onSelect={goToStep}>
              {renderLink(step)}
            </StoryProcessList>
            {picker}
          </div>
          <div className="col-span-7 flex h-full items-center pr-1.5">
            <div className="h-full max-h-[36rem] w-full">
              <Stage
                story={story}
                step={step}
                stamped={stamped}
                arriving={arriving}
                progress={progress}
              />
            </div>
          </div>
        </div>
        <p className="sr-only">
          {`Example: the message “${story.message.text}” becomes an order for ${story.ticket.assignee.name}, due ${story.ticket.deadline}, and ends up served.`}
        </p>
      </div>
    </div>
  );
}
