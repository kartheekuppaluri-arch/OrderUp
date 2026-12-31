import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useScroll } from 'motion/react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { BrandMark } from '@/components/shared/BrandMark';
import { Button } from '@/components/shared/Button';

const NAV_LINKS = [
  { label: 'How it works', id: 'how-it-works' },
  { label: 'The kitchen', id: 'kitchen-preview' },
  { label: 'Event planning', id: 'front-of-house' },
  { label: 'Readiness', id: 'kitchen-rush' },
];

export function LandingNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string | null>(null);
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

    const elements = [...document.querySelectorAll('main section[id]')];
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveSection(entry.target.id);
        }
      },
      { rootMargin: '-35% 0px -50% 0px', threshold: 0.01 },
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <header className="sticky top-0 z-50 border-b border-[#292827]/15 bg-[#F5EEDC]/97 pt-[env(safe-area-inset-top)]">
      <div className="page-x h-16 flex items-center justify-between gap-4">
        <Link to="/" aria-label="ORDER UP home" className="tap inline-flex items-center">
          <BrandMark size="md" />
        </Link>

        {/* Desktop links */}
        <nav aria-label="Primary landing navigation" className="hidden lg:flex items-center gap-6 lg:gap-9">
          {NAV_LINKS.map((link) => (
            <a
              key={link.id}
              href={`#${link.id}`}
              aria-current={activeSection === link.id ? 'true' : undefined}
              className="inline-flex min-h-11 items-center text-[15px] font-medium text-[#292827] decoration-[#C83E32] decoration-2 underline-offset-8 transition-colors hover:text-[#B03227] aria-[current]:underline"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden lg:flex items-center gap-4">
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
          className="press lg:hidden inline-flex h-11 w-11 items-center justify-center rounded-[6px] border border-[#292827] bg-[#FAF6EC] text-[#292827] cursor-pointer"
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
        <div className="pop-in lg:hidden border-t border-[#292827]/15 bg-[#FAF6EC] px-4 py-4 space-y-3">
          <nav aria-label="Mobile landing navigation" className="flex flex-col space-y-2">
            {NAV_LINKS.map((link) => (
              <a
                key={link.id}
                href={`#${link.id}`}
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
