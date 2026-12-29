import { useEffect } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, X, ArrowLeft } from 'lucide-react';
import { BrandMark } from '@/components/shared/BrandMark';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';
import { useKitchenStore } from '@/store/useKitchenStore';
import { cn } from '@/utils/cn';
import { APP_NAV_ITEMS } from './navigationConfig';

export function MobileNavigation() {
  const { mobileNavOpen, setMobileNavOpen, toggleMobileNav } = useWorkspaceStore();
  const workspace = useKitchenStore((state) => state.workspace);
  const location = useLocation();

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname, setMobileNavOpen]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileNavOpen, setMobileNavOpen]);

  return (
    <div className="lg:hidden">
      {/* Top compact bar */}
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-[#292827]/15 bg-[#FAF6EC]/95 backdrop-blur-sm px-4 py-3">
        <Link to="/" aria-label="Return to ORDER UP landing page">
          <BrandMark size="sm" />
        </Link>

        <div className="flex items-center gap-2.5">
          <span className="hidden sm:inline-block font-mono text-[11px] px-2 py-0.5 rounded-[4px] bg-[#EAE0C8] text-[#292827] border border-[#292827]/15">
            {workspace.name}
          </span>
          <button
            type="button"
            onClick={toggleMobileNav}
            aria-expanded={mobileNavOpen}
            aria-controls="mobile-kitchen-drawer"
            aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-[6px] border border-[#292827] bg-[#F5EEDC] text-[#292827] hover:bg-[#EAE0C8] cursor-pointer"
          >
            {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Slide-down drawer */}
      {mobileNavOpen && (
        <div
          id="mobile-kitchen-drawer"
          className="fixed inset-x-0 top-[57px] bottom-0 z-50 bg-[#292827]/40 backdrop-blur-[2px]"
          onClick={() => setMobileNavOpen(false)}
        >
          <nav
            aria-label="Mobile workspace navigation"
            className="bg-[#FAF6EC] border-b border-[#292827] px-4 py-4 shadow-lg max-h-[85vh] overflow-y-auto"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 pb-3 border-b border-[#292827]/12 flex items-center justify-between">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#76726C]">
                  Active Kitchen
                </p>
                <p className="text-sm font-semibold text-[#292827]">{workspace.name}</p>
              </div>
              <Link
                to="/"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#C83E32] hover:underline"
              >
                <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                Landing
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {APP_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.id}
                    to={item.path}
                    end={item.end}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-3 rounded-[6px] px-3 py-2.5 text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-[#292827] text-[#F5EEDC]'
                          : 'text-[#292827] hover:bg-[#EAE0C8]',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0',
                            isActive ? 'text-[#C83E32]' : 'text-[#54514C]',
                          )}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="truncate">{item.label}</div>
                          <div
                            className={cn(
                              'text-[11px] truncate',
                              isActive ? 'text-[#F5EEDC]/70' : 'text-[#76726C]',
                            )}
                          >
                            {item.description}
                          </div>
                        </div>
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </nav>
        </div>
      )}
    </div>
  );
}
