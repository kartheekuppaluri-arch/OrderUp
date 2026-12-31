import type { ReactNode } from 'react';
import { motion, type MotionValue } from 'motion/react';
import { Check } from 'lucide-react';
import { cn } from '@/utils/cn';
import { STEPS } from './storyData';

interface StoryProcessProps {
  step: number;
  /** One value per step, 0 to 1: how much of that step has been scrolled through. */
  fills: MotionValue<number>[];
  onSelect: (index: number) => void;
}

/** A small tag, like the ones that number a kitchen's stations. Filled means it is the one cooking. */
function StepTag({ index, step }: { index: number; step: number }) {
  return (
    <span
      className={cn(
        'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[3px] border font-mono text-xs transition-colors duration-300',
        index === step && 'border-[#C83E32] bg-[#C83E32] font-semibold text-[#FAF6EC]',
        index < step && 'border-[#292827] bg-[#FAF6EC] text-[#292827]',
        index > step && 'border-[#292827]/30 text-[#66625C]',
      )}
      aria-hidden="true"
    >
      {index + 1}
    </span>
  );
}

const Done = ({ show }: { show: boolean }) =>
  show ? (
    <>
      <Check className="pop-in h-3.5 w-3.5 shrink-0 text-[#2F6F4E]" strokeWidth={3} aria-hidden="true" />
      <span className="sr-only">(done)</span>
    </>
  ) : null;

/** Phones, and wherever the story is not pinned: five tags standing on one filling line. */
export function StoryProcessBar({ step, fills, onSelect }: StoryProcessProps) {
  return (
    <ol className="grid grid-cols-5" aria-label="Five stages of an order">
      {STEPS.map((item, index) => (
        <li key={item.tab} className="relative">
          <button
            type="button"
            onClick={() => onSelect(index)}
            aria-current={index === step ? 'step' : undefined}
            className="flex min-h-14 w-full cursor-pointer flex-col items-center justify-end gap-1 pb-2.5 sm:flex-row sm:items-center sm:justify-center sm:gap-2.5 sm:pb-1"
          >
            <StepTag index={index} step={step} />
            <span
              className={cn(
                'inline-flex items-center gap-0.5 text-[11px] font-semibold sm:text-sm',
                index === step ? 'text-[#292827]' : 'text-[#66625C]',
              )}
            >
              {item.tab}
              <span className="hidden sm:inline-flex">
                <Done show={index < step} />
              </span>
            </span>
          </button>
          <span className="absolute inset-x-0 bottom-0 h-[3px] bg-[#292827]/15" aria-hidden="true">
            <motion.span
              className="block h-full origin-left bg-[#C83E32]"
              style={{ scaleX: fills[index] }}
            />
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * Beside the pinned scene: the active stage opens up and carries the story's text.
 * Rows have fixed heights and slide apart by transform, so a step change measures nothing and
 * shifts no layout in the middle of a scroll.
 */
export function StoryProcessList({
  step,
  fills,
  onSelect,
  children,
}: StoryProcessProps & { children?: ReactNode }) {
  return (
    <ol
      aria-label="Five stages of an order"
      className="pb-[calc(var(--open)-var(--row))] [--open:11.75rem] [--row:3.4rem] [@media(max-height:759px)]:[--row:2.9rem]"
    >
      {STEPS.map((item, index) => {
        const active = index === step;
        return (
          <li
            key={item.tab}
            className={cn(
              'relative grid h-[var(--row)] grid-cols-[1.75rem_1fr] gap-x-5 transition-transform duration-[360ms] ease-[cubic-bezier(0.3,0.75,0.3,1)]',
              index > step && 'translate-y-[calc(var(--open)-var(--row))]',
            )}
          >
            {index < STEPS.length - 1 && (
              <span
                className={cn(
                  'absolute left-3.5 w-[2px] -translate-x-1/2 bg-[#292827]/15',
                  active ? 'top-[2.6rem] h-[calc(var(--open)-2.35rem)]' : 'top-[2.6rem] -bottom-1',
                )}
                aria-hidden="true"
              >
                <motion.span
                  className="block h-full origin-top bg-[#C83E32]"
                  style={{ scaleY: fills[index] }}
                />
              </span>
            )}
            <span className="pt-2" aria-hidden="true">
              <StepTag index={index} step={step} />
            </span>
            <div className={active ? 'pt-2.5' : ''}>
              <button
                type="button"
                onClick={() => onSelect(index)}
                aria-current={active ? 'step' : undefined}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-2 text-left',
                  active
                    ? 'text-sm font-semibold text-[#B03227]'
                    : 'h-11 w-full text-base font-semibold hover:text-[#B03227]',
                  index < step && 'text-[#292827]',
                  index > step && 'text-[#66625C]',
                )}
              >
                {item.tab}
                <Done show={index < step} />
              </button>
              <div className={active ? 'pop-in' : 'sr-only'}>
                <h3 className="mt-1 font-editorial whitespace-nowrap text-[1.4rem] leading-[1.12] text-[#292827] xl:text-[1.7rem]">
                  {item.title}
                </h3>
                <p className="mt-2 min-h-[4.6rem] max-w-md text-base leading-[1.55] text-[#54514C]">{item.body}</p>
                {active && children}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
