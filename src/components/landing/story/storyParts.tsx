import { MessageSquareText } from 'lucide-react';
import { MarkedMessage } from '@/components/shared/MarkedMessage';
import { STORY_MESSAGES } from '@/data/landingDemoData';
import type { DemoOrderStatus } from '@/types';
import { cn } from '@/utils/cn';
import { LANES, type Story } from './storyData';

export function StoryMessage({ story, marked }: { story: Story; marked: boolean }) {
  const { message, evidence } = story;
  return (
    <div>
      <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[#66625C]">
        <span className="inline-flex items-center gap-2">
          <MessageSquareText className="h-3.5 w-3.5 text-[#C83E32]" aria-hidden="true" />
          {message.channel}
        </span>
        <span>{message.sender}</span>
      </div>
      {/* Two lines tall from the start, so nothing below moves when the labels appear */}
      <div className="mt-2.5 flex items-center rounded-[8px] rounded-tl-[2px] border border-[#292827]/25 bg-[#FDFAF3] px-4 py-3 sm:px-5 lg:min-h-[5.7rem]">
        <p
          key={`${message.channel}-${marked}`}
          className="text-base leading-[1.8] text-[#292827] sm:text-lg sm:leading-[1.8]"
        >
          <MarkedMessage text={message.text} evidence={marked ? evidence : []} />
        </p>
      </div>
    </div>
  );
}

/** What buries a request: replies that answer nothing. */
export const REPLIES = [
  { from: 'Kabir', text: 'wait is the canteen open today' },
  { from: 'Diya', text: '+1' },
  { from: 'Siddharth', text: 'I thought someone already did this?' },
  { from: 'Meera', text: 'who is bringing the extension cords' },
];

export function Reply({ index }: { index: number }) {
  const reply = REPLIES[index];
  return (
    <p className="w-fit max-w-full rounded-[8px] rounded-tl-[2px] bg-[#EAE0C8] px-3.5 py-2 text-sm text-[#54514C] lg:text-base">
      <span className="mr-2 font-semibold text-[#292827]">{reply.from}</span>
      {reply.text}
    </p>
  );
}

export function Verdict({ className }: { className?: string }) {
  return (
    <p className={cn('font-editorial text-2xl leading-[1.15] text-[#292827] sm:text-[1.75rem]', className)}>
      No owner. No deadline. <span className="whitespace-nowrap text-[#C83E32]">No ticket.</span>
    </p>
  );
}

/** The three kitchen lanes over the rail that tickets hang from. */
export function LaneRail({ status }: { status: DemoOrderStatus }) {
  return (
    <div aria-hidden="true">
      <div className="grid grid-cols-3">
        {LANES.map((lane) => (
          <span
            key={lane.status}
            className={cn(
              'py-1.5 text-center font-mono text-[11px] font-semibold uppercase tracking-wide transition-colors duration-300',
              lane.status === status ? 'text-[#B03227]' : 'text-[#66625C]',
            )}
          >
            {lane.label}
          </span>
        ))}
      </div>
      <div className="grid h-2 grid-cols-3 overflow-hidden rounded-[2px] bg-[#292827]">
        {LANES.map((lane) => (
          <span
            key={lane.status}
            className={cn(
              'transition-colors duration-300',
              lane.status === status && 'bg-[#C83E32]',
            )}
          />
        ))}
      </div>
    </div>
  );
}

export function MessagePicker({
  selected,
  onSelect,
}: {
  selected: number;
  onSelect: (index: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Sample chat messages">
      <span className="mr-1 text-xs text-[#66625C]">Start from</span>
      {STORY_MESSAGES.map((item, index) => (
        <button
          key={item.channel}
          type="button"
          onClick={() => onSelect(index)}
          aria-pressed={index === selected}
          className={cn(
            'tap press cursor-pointer rounded-[5px] border px-2.5 py-1.5 font-mono text-[11px] font-semibold',
            index === selected
              ? 'border-[#292827] bg-[#FAF6EC] text-[#292827]'
              : 'border-[#292827]/20 text-[#54514C] hover:bg-[#EAE0C8]',
          )}
        >
          {item.channel}
        </button>
      ))}
    </div>
  );
}
