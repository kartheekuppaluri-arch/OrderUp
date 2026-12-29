import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/shared/Button';

export function FinalCtaSection() {
  return (
    <section className="py-16 sm:py-24 bg-[#EAE0C8]/75 border-b border-[#292827]/15">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 text-center">
        <span className="inline-block -rotate-2 bg-[#C83E32] text-[#F5EEDC] border border-[#292827] px-3 py-1 font-mono text-xs font-semibold uppercase tracking-[0.18em] shadow-[2px_2px_0px_#292827]">
          ORDER UP!
        </span>

        <h2 className="mt-6 font-editorial text-4xl sm:text-5xl lg:text-6xl text-[#292827] leading-[1.05]">
          Ready to run a tighter kitchen?
        </h2>

        <p className="mt-4 text-base sm:text-lg text-[#54514C] max-w-xl mx-auto">
          Step inside the workspace shell and explore the foundation built for student clubs,
          technical societies, and college event teams.
        </p>

        <div className="mt-8 flex justify-center">
          <Link to="/app">
            <Button
              variant="primary"
              size="lg"
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              Enter ORDER UP
            </Button>
          </Link>
        </div>
      </div>
    </section>
  );
}
