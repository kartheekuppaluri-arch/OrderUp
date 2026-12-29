import { motion, useReducedMotion } from 'motion/react';
import { MessageCircleWarning, HelpCircle, CalendarX2 } from 'lucide-react';
import { Badge } from '@/components/shared/Badge';

const CHAOS_SLIPS = [
  {
    id: 'slip-1',
    tag: 'WhatsApp • 11:42 PM',
    text: '"Wait, did anyone book the projector for Friday or was that Siddharth?"',
    meta: 'Owner: Unknown',
    tilt: '-rotate-2',
    icon: MessageCircleWarning,
  },
  {
    id: 'slip-2',
    tag: 'Sticky Note',
    text: '"Sponsorship deck v4 FINAL_final2 — needs edits before 5 PM!"',
    meta: 'Deadline: Today?',
    tilt: 'rotate-2',
    icon: CalendarX2,
  },
  {
    id: 'slip-3',
    tag: 'Discord #general',
    text: '"Can someone handle registration desk + design + speaker pickup?"',
    meta: '3 tasks • 1 overloaded person',
    tilt: '-rotate-1',
    icon: HelpCircle,
  },
];

export function ChaosSection() {
  const shouldReduceMotion = useReducedMotion();

  return (
    <section
      id="product"
      className="py-16 sm:py-24 border-b border-[#292827]/15 bg-[#FAF6EC]/60"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-5">
            <Badge variant="outline" mono className="mb-4">
              01 / The Problem
            </Badge>
            <h2 className="font-editorial text-3xl sm:text-4xl lg:text-5xl text-[#292827] leading-[1.08]">
              Every great event starts with a little chaos.
            </h2>
            <p className="mt-4 text-base text-[#54514C] leading-relaxed">
              Club work rarely fails from a lack of effort. It slips when tasks stay buried in
              scrolling group chats, deadlines live in people&apos;s heads, and nobody sees who is
              already stretched thin.
            </p>
            <ul className="mt-6 space-y-2.5 text-sm text-[#292827]">
              <li className="flex items-center gap-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#C83E32]" aria-hidden="true" />
                <span>Responsibilities lost across chat threads</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#C83E32]" aria-hidden="true" />
                <span>Deadlines noticed only the night before</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#C83E32]" aria-hidden="true" />
                <span>No clear answer to &ldquo;are we actually ready?&rdquo;</span>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-7">
            <div className="relative grid sm:grid-cols-2 gap-4 sm:gap-5 p-4 sm:p-6 rounded-[8px] border border-dashed border-[#292827]/30 bg-[#F5EEDC]">
              {CHAOS_SLIPS.map((slip, index) => {
                const Icon = slip.icon;
                return (
                  <motion.div
                    key={slip.id}
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.3 }}
                    transition={{ duration: 0.4, delay: shouldReduceMotion ? 0 : index * 0.08 }}
                    className={`rounded-[3px] border border-[#292827] bg-[#FAF6EC] p-4 shadow-[3px_3px_0px_#292827] ${slip.tilt} ${
                      index === 2 ? 'sm:col-span-2 sm:max-w-md sm:mx-auto' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-[#C83E32] font-semibold">
                        {slip.tag}
                      </span>
                      <Icon className="h-4 w-4 text-[#76726C]" aria-hidden="true" />
                    </div>
                    <p className="text-sm font-medium text-[#292827] leading-snug">{slip.text}</p>
                    <p className="mt-3 pt-2 border-t border-dashed border-[#292827]/20 font-mono text-[11px] text-[#76726C]">
                      {slip.meta}
                    </p>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
