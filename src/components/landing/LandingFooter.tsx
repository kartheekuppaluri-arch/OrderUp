import { Link } from 'react-router-dom';
import { BrandMark } from '@/components/shared/BrandMark';

export function LandingFooter() {
  return (
    <footer className="bg-[#292827] text-[#F5EEDC] pt-12 pb-[max(3rem,env(safe-area-inset-bottom))]">
      <div className="page-x">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8 pb-10 border-b border-[#F5EEDC]/15">
          <div className="sm:col-span-2">
            <BrandMark variant="light" size="md" showTagline />
            <p className="mt-3 text-sm text-[#F5EEDC]/75 max-w-md leading-relaxed">
              Tasks, crew, dates, venues and sign-ups for student clubs, technical societies and college
              event teams, run like a good kitchen.
            </p>
          </div>

          <div>
            <p className="text-sm font-semibold text-[#F5EEDC]/70 mb-3">
              Navigation
            </p>
            <ul className="lg:space-y-2 text-sm text-[#F5EEDC]/85">
              <li>
                <a href="#kitchen-preview" className="inline-flex items-center max-lg:min-h-11 hover:text-[#E8685C] transition-colors">
                  Kitchen
                </a>
              </li>
              <li>
                <a href="#how-it-works" className="inline-flex items-center max-lg:min-h-11 hover:text-[#E8685C] transition-colors">
                  How it works
                </a>
              </li>
              <li>
                <a href="#front-of-house" className="inline-flex items-center max-lg:min-h-11 hover:text-[#E8685C] transition-colors">
                  Event planning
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
            <p className="text-sm font-semibold text-[#F5EEDC]/70 mb-3">
              About
            </p>
            <ul className="space-y-2 text-sm text-[#F5EEDC]/80">
              <li>Runs in your browser, no login needed</li>
              <li>Demo Workspace: VIT Tech Collective</li>
              <li>Built with React, TypeScript &amp; Motion</li>
              <li>
                Campus map ©{' '}
                <a href="https://www.openstreetmap.org/copyright" className="underline hover:text-[#E8685C]">
                  OpenStreetMap contributors
                </a>
              </li>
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
