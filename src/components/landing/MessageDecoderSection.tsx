import { ArrowRight, Check, MessageSquareText, Sparkles } from 'lucide-react';
import { Badge } from '@/components/shared/Badge';
import { Card } from '@/components/shared/Card';

export function MessageDecoderSection() {
  return (
    <section className="py-16 sm:py-24 border-b border-[#292827]/15">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-10">
          <Badge variant="outline" mono className="mb-4">
            05 / Message Decoder
          </Badge>
          <h2 className="font-editorial text-3xl sm:text-4xl lg:text-5xl text-[#292827] leading-[1.08]">
            Your group chat is not a project manager.
          </h2>
          <p className="mt-4 text-base text-[#54514C] leading-relaxed">
            Turn informal chat messages into structured order drafts. You always review, adjust, and
            approve every ticket before it enters the Kitchen.
          </p>
        </div>

        <div className="grid lg:grid-cols-11 gap-5 items-center">
          {/* Chat Input */}
          <Card variant="editorial" className="lg:col-span-5 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-dashed border-[#292827]/20">
              <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#76726C]">
                <MessageSquareText className="h-3.5 w-3.5 text-[#C83E32]" aria-hidden="true" />
                Group Chat Input
              </span>
              <span className="font-mono text-[11px] text-[#76726C]">#events-core</span>
            </div>

            <div className="mt-4 rounded-[8px] rounded-tl-[2px] border border-[#292827]/20 bg-[#EAE0C8]/75 p-4">
              <p className="font-mono text-[11px] font-semibold text-[#C83E32] mb-1">
                Club Lead • 10:14 AM
              </p>
              <p className="text-base font-medium text-[#292827]">
                &ldquo;Rahul, please confirm the venue by Friday.&rdquo;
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

            <div className="mt-4 space-y-2.5 text-sm">
              <div className="flex items-center justify-between border-b border-[#292827]/10 pb-2">
                <span className="text-[#76726C]">Order Title</span>
                <span className="font-semibold text-[#292827]">Confirm venue</span>
              </div>
              <div className="flex items-center justify-between border-b border-[#292827]/10 pb-2">
                <span className="text-[#76726C]">Suggested Assignee</span>
                <span className="font-medium text-[#292827]">Rahul</span>
              </div>
              <div className="flex items-center justify-between pb-1">
                <span className="text-[#76726C]">Deadline</span>
                <span className="font-mono text-xs font-semibold text-[#C83E32]">Friday</span>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-dashed border-[#292827]/20 flex items-center justify-between gap-2">
              <span className="text-xs text-[#76726C]">Editable before adding to Kitchen</span>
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
