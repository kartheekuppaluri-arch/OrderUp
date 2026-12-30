import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Check, MessageSquareText, Sparkles } from 'lucide-react';
import { Badge } from '@/components/shared/Badge';
import { Card } from '@/components/shared/Card';

const DECODER_SAMPLES = [
  {
    id: 'sample-1',
    channel: '#events-core',
    sender: 'Club Lead • 10:14 AM',
    message: 'Rahul, please confirm the venue by Friday.',
    title: 'Confirm venue',
    assignee: 'Rahul',
    deadline: 'Friday',
  },
  {
    id: 'sample-2',
    channel: '#design-line',
    sender: 'Event Head • 4:32 PM',
    message: 'Meera, can we get the TechFest poster ready by Thursday?',
    title: 'Finalise TechFest poster',
    assignee: 'Meera',
    deadline: 'Thursday',
  },
  {
    id: 'sample-3',
    channel: '#sponsors',
    sender: 'President • 9:05 PM',
    message: 'Ananya, please share the sponsorship deck before Monday.',
    title: 'Share sponsorship deck',
    assignee: 'Ananya',
    deadline: 'Monday',
  },
];

export function MessageDecoderSection() {
  const shouldReduceMotion = useReducedMotion();
  const [sampleIndex, setSampleIndex] = useState(0);
  const sample = DECODER_SAMPLES[sampleIndex];

  const pills = [
    { label: 'Order Title', value: sample.title, highlight: false },
    { label: 'Suggested Assignee', value: sample.assignee, highlight: false },
    { label: 'Deadline', value: sample.deadline, highlight: true },
  ];

  return (
    <section id="message-decoder" className="py-16 sm:py-24 border-b border-[#292827]/15">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <Badge variant="outline" mono className="mb-4">
              05 / Message Decoder
            </Badge>
            <h2 className="font-editorial text-3xl sm:text-4xl lg:text-5xl text-[#292827] leading-[1.06]">
              Your group chat is not a project manager.
            </h2>
            <p className="mt-4 text-base text-[#54514C] leading-[1.6]">
              Turn informal chat messages into structured order drafts. You always review, adjust,
              and approve every ticket before it enters the Kitchen.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Sample chat messages">
            {DECODER_SAMPLES.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSampleIndex(idx)}
                aria-pressed={idx === sampleIndex}
                className={`tap press rounded-[5px] px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider border transition-colors cursor-pointer ${
                  idx === sampleIndex
                    ? 'bg-[#292827] text-[#F5EEDC] border-[#292827]'
                    : 'bg-[#FAF6EC] text-[#292827] border-[#292827]/20 hover:bg-[#EAE0C8]'
                }`}
              >
                Sample 0{idx + 1}
              </button>
            ))}
          </div>
        </div>

        <div className="grid lg:grid-cols-11 gap-5 items-center">
          {/* Chat Input */}
          <Card variant="editorial" className="lg:col-span-5 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-dashed border-[#292827]/20">
              <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#66625C]">
                <MessageSquareText className="h-3.5 w-3.5 text-[#C83E32]" aria-hidden="true" />
                Group Chat Input
              </span>
              <span className="font-mono text-[11px] text-[#66625C]">{sample.channel}</span>
            </div>

            <div className="mt-4 rounded-[8px] rounded-tl-[2px] border border-[#292827]/20 bg-[#EAE0C8]/75 p-4">
              <p className="font-mono text-[11px] font-semibold text-[#C83E32] mb-1">
                {sample.sender}
              </p>
              <p className="text-base font-medium text-[#292827]">
                &ldquo;{sample.message}&rdquo;
              </p>
            </div>
          </Card>

          {/* Decoder arrow */}
          <div className="lg:col-span-1 flex items-center justify-center py-2">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#292827] bg-[#C83E32] text-[#F5EEDC] shadow-[2px_2px_0px_#292827] rotate-90 lg:rotate-0">
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>

          {/* Structured Draft Output */}
          <Card variant="ticket" className="lg:col-span-5 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-dashed border-[#292827]/25">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#292827] font-semibold">
                <Sparkles className="h-3.5 w-3.5 text-[#C83E32]" aria-hidden="true" />
                Proposed Order Draft
              </span>
              <Badge variant="mustard" mono>
                Review Before Creating
              </Badge>
            </div>

            <div key={sample.id} className="mt-4 space-y-2.5 text-sm">
              {pills.map((pill, idx) => (
                <motion.div
                  key={`${sample.id}-${pill.label}`}
                  initial={
                    shouldReduceMotion ? false : { opacity: 0, y: 6, scale: 0.98 }
                  }
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={
                    shouldReduceMotion
                      ? { duration: 0 }
                      : { duration: 0.36, delay: idx * 0.05, ease: [0.2, 0.8, 0.2, 1] }
                  }
                  className="flex items-center justify-between border-b border-[#292827]/10 pb-2 last:border-b-0 last:pb-0"
                >
                  <span className="text-[#66625C]">{pill.label}</span>
                  <span
                    className={
                      pill.highlight
                        ? 'font-mono text-xs font-semibold text-[#C83E32]'
                        : 'font-semibold text-[#292827]'
                    }
                  >
                    {pill.value}
                  </span>
                </motion.div>
              ))}
            </div>

            <div className="mt-4 pt-3 border-t border-dashed border-[#292827]/20 flex items-center justify-between gap-2">
              <span className="text-xs text-[#66625C]">Editable before adding to Kitchen</span>
              <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#DFEDE4] border border-[#2F6F4E]/30 px-2.5 py-1 text-[11px] font-semibold text-[#22543A]">
                <Check className="h-3 w-3" aria-hidden="true" />
                Confirm &amp; Add
              </span>
            </div>
          </Card>
        </div>
      </div>
    </section>
  );
}
