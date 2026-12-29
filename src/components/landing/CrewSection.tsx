import { motion, useReducedMotion } from 'motion/react';
import { Avatar } from '@/components/shared/Avatar';
import { Badge } from '@/components/shared/Badge';
import { Card } from '@/components/shared/Card';
import { CREW_SAMPLE_ROSTER } from '@/data/landingDemoData';

export function CrewSection() {
  const shouldReduceMotion = useReducedMotion();

  return (
    <section
      id="features"
      className="py-16 sm:py-24 border-b border-[#292827]/15 bg-[#FAF6EC]/60"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <Badge variant="outline" mono className="mb-4">
              03 / The Crew
            </Badge>
            <h2 className="font-editorial text-3xl sm:text-4xl lg:text-5xl text-[#292827] leading-[1.08]">
              Everyone has a role. Everyone has an order.
            </h2>
          </div>
          <p className="text-sm sm:text-base text-[#54514C] max-w-md">
            See who is carrying too much before burnout hits. Workload stays visible across every
            project and event.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {CREW_SAMPLE_ROSTER.map((member, index) => {
            const pct = Math.round((member.activeOrders / member.capacity) * 100);
            const isBusy = member.activeOrders >= 4;

            return (
              <motion.div
                key={member.name}
                initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.35, delay: shouldReduceMotion ? 0 : index * 0.06 }}
              >
                <Card variant="editorial" className="p-5 h-full flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <Avatar
                        initials={member.initials}
                        name={member.name}
                        size="md"
                        tone={isBusy ? 'tomato' : 'charcoal'}
                      />
                      <Badge variant={isBusy ? 'tomato' : 'herb'} mono>
                        {member.status}
                      </Badge>
                    </div>

                    <h3 className="mt-4 text-base font-semibold text-[#292827]">{member.name}</h3>
                    <p className="text-xs font-medium text-[#76726C]">{member.role}</p>

                    <p className="mt-3 text-xs text-[#54514C] leading-relaxed">
                      On the line: <span className="text-[#292827] font-medium">{member.currentTask}</span>
                    </p>
                  </div>

                  <div className="mt-5 pt-3 border-t border-dashed border-[#292827]/20">
                    <div className="flex items-center justify-between font-mono text-[11px] mb-1.5">
                      <span className="text-[#76726C]">ACTIVE ORDERS</span>
                      <span className="font-semibold text-[#292827]">
                        {member.activeOrders}/{member.capacity}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#EAE0C8] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          isBusy ? 'bg-[#C83E32]' : 'bg-[#292827]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </Card>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
