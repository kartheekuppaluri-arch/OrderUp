import { Link } from 'react-router-dom';
import { BrandMark } from '@/components/shared/BrandMark';

export function LandingFooter() {
  return (
    <footer className="bg-[#292827] text-[#F5EEDC] pt-12 pb-[max(3rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8 pb-10 border-b border-[#F5EEDC]/15">
          <div className="sm:col-span-2">
            <BrandMark variant="light" size="md" showTagline />
            <p className="mt-3 text-sm text-[#F5EEDC]/75 max-w-md leading-relaxed">
              ORDER UP is a project and task management platform for student clubs, technical
              societies, and college event teams—powered by a crisp restaurant kitchen metaphor.
            </p>
          </div>

          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.15em] text-[#F5EEDC]/70 mb-3">
              Navigation
            </p>
            <ul className="lg:space-y-2 text-sm text-[#F5EEDC]/85">
              <li>
                <a href="#product" className="inline-flex items-center max-lg:min-h-11 hover:text-[#E8685C] transition-colors">
                  Product
                </a>
              </li>
              <li>
                <a href="#how-it-works" className="inline-flex items-center max-lg:min-h-11 hover:text-[#E8685C] transition-colors">
                  How it works
                </a>
              </li>
              <li>
                <a href="#features" className="inline-flex items-center max-lg:min-h-11 hover:text-[#E8685C] transition-colors">
                  Features
                </a>
              </li>
              <li>
                <Link to="/app" className="inline-flex items-center max-lg:min-h-11 hover:text-[#E8685C] transition-colors">
                  Open Kitchen
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.15em] text-[#F5EEDC]/70 mb-3">
              About
            </p>
            <ul className="space-y-2 text-sm text-[#F5EEDC]/80">
              <li>Runs in your browser, no login needed</li>
              <li>Demo Workspace: VIT Tech Collective</li>
              <li>Built with React, TypeScript &amp; Motion</li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#F5EEDC]/60">
          <p>&copy; {new Date().getFullYear()} ORDER UP. Built for student organisations.</p>
          <p className="font-mono">PLAN IT. ASSIGN IT. TRACK IT. SERVE IT.</p>
        </div>
      </div>
    </footer>
  );
}
