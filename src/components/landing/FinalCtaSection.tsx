import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { InkStamp } from '@/components/shared/InkStamp';
import { RegistrationMarks } from './RegistrationMarks';

export function FinalCtaSection() {
  return (
    <section className="relative overflow-hidden border-b border-[#292827]/15 bg-[#EAE0C8]/75 py-20 sm:py-28 lg:py-36">
      <RegistrationMarks />
      <div className="page-x relative grid items-end gap-x-12 gap-y-6 lg:grid-cols-12">
        <h2 className="font-editorial text-[clamp(2.7rem,12vw,4rem)] leading-[0.98] tracking-[-0.035em] text-[#292827] lg:col-span-8 lg:text-[clamp(4.5rem,6.6vw,8rem)]">
          Ready to run a tighter kitchen?
        </h2>
        <div className="lg:col-span-4 lg:pb-3">
          {/* The page signs off with the same stamp a finished order gets */}
          <InkStamp size="lg" rotate={-5} land whenVisible className="max-lg:hidden">
            Order up!
          </InkStamp>
          <p className="max-w-md text-lg leading-relaxed text-[#54514C] lg:mt-8">
            Step inside a working kitchen for student clubs, technical societies and college event
            teams. No login needed.
          </p>
          <Link to="/app" className="mt-7 inline-block max-sm:w-full max-sm:[&>button]:w-full">
            <Button variant="primary" size="lg" rightIcon={<ArrowRight className="h-4 w-4" />}>
              Enter ORDER UP
            </Button>
          </Link>
        </div>
      </div>
    </section>
  );
}
