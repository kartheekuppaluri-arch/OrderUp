import { Link, NavLink } from 'react-router-dom';
import { ArrowLeft, ChevronsUpDown } from 'lucide-react';
import { BrandMark } from '@/components/shared/BrandMark';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';
import { cn } from '@/utils/cn';
import { APP_NAV_ITEMS } from './navigationConfig';

export function Sidebar() {
  const workspace = useWorkspaceStore((state) => state.workspace);

  const primaryItems = APP_NAV_ITEMS.filter((item) => item.id !== 'settings');
  const settingsItem = APP_NAV_ITEMS.find((item) => item.id === 'settings');

  return (
    <aside
      aria-label="Workspace navigation"
      className="hidden lg:flex lg:flex-col lg:w-68 lg:shrink-0 border-r border-[#292827]/15 bg-[#FAF6EC] min-h-screen sticky top-0 h-screen"
    >
      {/* Top brand bar */}
      <div className="px-5 pt-5 pb-4 border-b border-[#292827]/12">
        <Link
          to="/"
          className="inline-flex items-center rounded-[4px] focus-visible:outline-2 focus-visible:outline-[#C83E32]"
          aria-label="Return to ORDER UP landing page"
        >
          <BrandMark size="sm" showTagline />
        </Link>

        {/* Workspace identity switcher placeholder */}
        <div
          className="mt-4 flex items-center justify-between gap-2 rounded-[6px] border border-[#292827]/20 bg-[#F5EEDC] px-3 py-2"
          title="Demo workspace for Phase 1"
        >
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#76726C]">
              Active Kitchen
            </p>
            <p className="truncate text-sm font-semibold text-[#292827]">{workspace.name}</p>
          </div>
          <ChevronsUpDown className="h-4 w-4 shrink-0 text-[#76726C]" aria-hidden="true" />
        </div>
      </div>

      {/* Main navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main sections">
        <p className="px-3 pb-1.5 font-mono text-[10px] uppercase tracking-[0.15em] text-[#76726C]">
          Station Menu
        </p>
        {primaryItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.id}
              to={item.path}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'group flex items-center gap-3 rounded-[6px] px-3 py-2.5 text-sm font-medium transition-all duration-150',
                  isActive
                    ? 'bg-[#292827] text-[#F5EEDC] shadow-[2px_2px_0px_#C83E32]'
                    : 'text-[#292827]/80 hover:bg-[#EAE0C8] hover:text-[#292827]',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0 transition-colors',
                      isActive ? 'text-[#C83E32]' : 'text-[#54514C] group-hover:text-[#292827]',
                    )}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Settings & Contextual footer */}
      <div className="px-3 py-4 border-t border-[#292827]/12 space-y-3">
        {settingsItem && (
          <NavLink
            to={settingsItem.path}
            className={({ isActive }) =>
              cn(
                'group flex items-center gap-3 rounded-[6px] px-3 py-2 text-sm font-medium transition-all duration-150',
                isActive
                  ? 'bg-[#292827] text-[#F5EEDC] shadow-[2px_2px_0px_#C83E32]'
                  : 'text-[#292827]/80 hover:bg-[#EAE0C8] hover:text-[#292827]',
              )
            }
          >
            {({ isActive }) => {
              const Icon = settingsItem.icon;
              return (
                <>
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      isActive ? 'text-[#C83E32]' : 'text-[#54514C] group-hover:text-[#292827]',
                    )}
                    aria-hidden="true"
                  />
                  <span>{settingsItem.label}</span>
                </>
              );
            }}
          </NavLink>
        )}

        <div className="rounded-[6px] border border-dashed border-[#292827]/20 bg-[#F5EEDC]/70 px-3 py-2.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#C83E32] font-semibold">
              Phase 01
            </span>
            <span className="font-mono text-[10px] text-[#76726C]">Shell v0.1</span>
          </div>
          <p className="mt-1 text-xs text-[#54514C] leading-snug">
            Foundation & navigation active. Core workflows arrive in Phase 2.
          </p>
          <Link
            to="/"
            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#292827] hover:text-[#C83E32] transition-colors"
          >
            <ArrowLeft className="h-3 w-3" aria-hidden="true" />
            Back to story
          </Link>
        </div>
      </div>
    </aside>
  );
}
