import { Link, NavLink } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowLeft } from 'lucide-react';
import { sharedKitchensOn } from '@/data-layer/config';
import { BrandMark } from '@/components/shared/BrandMark';
import { useKitchenStore } from '@/store/useKitchenStore';
import { useClub } from '@/store/clubContext';
import { cn } from '@/utils/cn';
import { settle } from '@/utils/motion';
import { useNavItems } from './navigationConfig';

/** Slides between menu items, so the eye can follow where you went. */
function ActiveMarker() {
  return (
    <motion.span
      layoutId="sidebar-active"
      transition={settle}
      aria-hidden="true"
      className="absolute inset-0 rounded-[6px] bg-[#292827] shadow-[2px_2px_0px_#C83E32]"
    />
  );
}

export function Sidebar() {
  const workspace = useKitchenStore((state) => state.workspace);

  const inClub = useClub() !== null;

  const items = useNavItems();
  const primaryItems = items.filter((item) => item.id !== 'settings');
  const settingsItem = items.find((item) => item.id === 'settings');

  return (
    // layoutRoot: the bar is pinned, so page scroll must not count as movement
    <motion.aside
      layoutRoot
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

        {/* Workspace identity */}
        <div
          className="mt-4 rounded-[6px] border border-[#292827]/20 bg-[#F5EEDC] px-3 py-2"
          title={workspace.name}
        >
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#66625C]">
              Active Kitchen
            </p>
            <p className="truncate text-sm font-semibold text-[#292827]">{workspace.name}</p>
            {(inClub || sharedKitchensOn) && (
              <Link to="/clubs" className="text-xs font-medium text-[#B03227] hover:underline">
                {inClub ? 'Your clubs and account' : 'Open your own club'}
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Main navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main sections">
        <p className="px-3 pb-1.5 font-mono text-[10px] uppercase tracking-[0.15em] text-[#66625C]">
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
                  'group relative flex min-h-11 items-center gap-3 rounded-[6px] px-3 py-2 text-sm font-medium transition-colors duration-150',
                  isActive
                    ? 'text-[#F5EEDC]'
                    : 'text-[#292827]/80 hover:bg-[#EAE0C8] hover:text-[#292827]',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && <ActiveMarker />}
                  <Icon
                    className={cn(
                      'relative h-4 w-4 shrink-0 transition-colors',
                      isActive ? 'text-[#E8685C]' : 'text-[#54514C] group-hover:text-[#292827]',
                    )}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <span className="relative truncate">{item.label}</span>
                  {Boolean(item.waiting) && (
                    <span className="relative ml-auto font-mono text-xs tabular-nums">
                      {item.waiting}
                      <span className="sr-only"> for you</span>
                    </span>
                  )}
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
                'group relative flex min-h-11 items-center gap-3 rounded-[6px] px-3 py-2 text-sm font-medium transition-colors duration-150',
                isActive
                  ? 'text-[#F5EEDC]'
                  : 'text-[#292827]/80 hover:bg-[#EAE0C8] hover:text-[#292827]',
              )
            }
          >
            {({ isActive }) => {
              const Icon = settingsItem.icon;
              return (
                <>
                  {isActive && <ActiveMarker />}
                  <Icon
                    className={cn(
                      'relative h-4 w-4 shrink-0',
                      isActive ? 'text-[#E8685C]' : 'text-[#54514C] group-hover:text-[#292827]',
                    )}
                    aria-hidden="true"
                  />
                  <span className="relative">{settingsItem.label}</span>
                </>
              );
            }}
          </NavLink>
        )}

        <div className="rounded-[6px] border border-dashed border-[#292827]/20 bg-[#F5EEDC]/70 px-3 py-2.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#C83E32] font-semibold">
              Kitchen OS
            </span>
            <span className="font-mono text-[10px] text-[#66625C]">v0.1</span>
          </div>
          <p className="mt-1 text-xs text-[#54514C] leading-snug">
            Kitchen, Crew, Intelligence &amp; Message Decoder active.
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
    </motion.aside>
  );
}
