import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { InkStamp } from '@/components/shared/InkStamp';
import { RegistrationMarks } from './RegistrationMarks';

export function FinalCtaSection() {
  return (
    <section className="relative overflow-hidden py-20 sm:py-28 bg-[#EAE0C8]/75 border-b border-[#292827]/15">
      <RegistrationMarks />
      <div className="relative mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 text-center">
        {/* The page signs off with the same stamp a finished order gets */}
        <InkStamp size="lg" rotate={-5} land whenVisible>
          Order up!
        </InkStamp>

        <h2 className="mt-6 font-editorial text-4xl sm:text-5xl lg:text-6xl text-[#292827] leading-[1.05]">
          Ready to run a tighter kitchen?
        </h2>

        <p className="mt-4 text-base sm:text-lg text-[#54514C] max-w-xl mx-auto">
          Step inside a working kitchen built for student clubs, technical societies, and college
          event teams.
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
