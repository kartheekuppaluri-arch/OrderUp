import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useScroll } from 'motion/react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { BrandMark } from '@/components/shared/BrandMark';
import { Button } from '@/components/shared/Button';

const NAV_LINKS = [
  { label: 'Product', href: '#product' },
  { label: 'How it works', href: '#how-it-works' },
  { label: 'Features', href: '#features' },
];

const LANDING_SECTIONS = [
  { id: 'product', num: '01', label: 'Chaos' },
  { id: 'how-it-works', num: '02', label: 'Kitchen' },
  { id: 'features', num: '03', label: 'Crew' },
  { id: 'kitchen-rush', num: '04', label: 'Rush' },
  { id: 'message-decoder', num: '05', label: 'Decoder' },
];

export function LandingNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('01');
  const shouldReduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;

    const elements = LANDING_SECTIONS.map((s) => document.getElementById(s.id)).filter(
      (el): el is HTMLElement => el !== null,
    );
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const match = LANDING_SECTIONS.find((s) => s.id === entry.target.id);
            if (match) setActiveSection(match.num);
          }
        }
      },
      { rootMargin: '-35% 0px -50% 0px', threshold: 0.01 },
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <header className="sticky top-0 z-50 border-b border-[#292827]/15 bg-[#F5EEDC]/97 pt-[env(safe-area-inset-top)]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link to="/" aria-label="ORDER UP home" className="tap inline-flex items-center">
          <BrandMark size="md" />
        </Link>

        {/* Desktop links */}
        <nav aria-label="Primary landing navigation" className="hidden md:flex items-center gap-8">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="inline-flex min-h-11 items-center text-sm font-medium text-[#292827]/85 hover:text-[#C83E32] transition-colors"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-4">
          {/* Desktop 01-05 active section indicator */}
          <div
            className="hidden lg:flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-[#66625C]"
            aria-label="Current story section"
          >
            {LANDING_SECTIONS.map((sec) => {
              const isActive = activeSection === sec.num;
              return (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  title={sec.label}
                  className={`px-1.5 py-0.5 rounded-[3px] transition-colors ${
                    isActive
                      ? 'bg-[#292827] text-[#F5EEDC] font-semibold'
                      : 'hover:text-[#292827]'
                  }`}
                >
                  {sec.num}
                </a>
              );
            })}
          </div>

          <Link to="/app">
            <Button variant="primary" size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />}>
              Open Kitchen
            </Button>
          </Link>
        </div>

        {/* Mobile menu toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="press md:hidden inline-flex h-11 w-11 items-center justify-center rounded-[6px] border border-[#292827] bg-[#FAF6EC] text-[#292827] cursor-pointer"
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {/* 2px Terracotta Scroll-Progress Rail */}
      <div className="h-[2px] w-full bg-[#292827]/10 overflow-hidden" aria-hidden="true">
        <motion.div
          className="h-full bg-[#C83E32] origin-left"
          style={{ scaleX: shouldReduceMotion ? 0 : scrollYProgress }}
        />
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="pop-in md:hidden border-t border-[#292827]/15 bg-[#FAF6EC] px-4 py-4 space-y-3">
          <nav aria-label="Mobile landing navigation" className="flex flex-col space-y-2">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="flex min-h-12 items-center rounded-[5px] px-3 text-base font-medium text-[#292827] hover:bg-[#EAE0C8]"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <Link to="/app" onClick={() => setMobileOpen(false)} className="block pt-1">
            <Button
              variant="primary"
              size="md"
              className="w-full"
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              Open Kitchen
            </Button>
          </Link>
        </div>
      )}
    </header>
  );
}
