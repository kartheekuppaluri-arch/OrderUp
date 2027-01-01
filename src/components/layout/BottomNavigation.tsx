import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ArrowLeft, FileText, MoreHorizontal } from 'lucide-react';
import { sharedKitchensOn } from '@/data-layer/config';
import { BrandMark } from '@/components/shared/BrandMark';
import { Modal } from '@/components/shared/Modal';
import { ZReportModal } from '@/components/reports/ZReportModal';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';
import { useKitchenStore } from '@/store/useKitchenStore';
import { useClub } from '@/store/clubContext';
import { cn } from '@/utils/cn';
import { useNavItems } from './navigationConfig';

const TAB_LABELS: Record<string, string> = {
  overview: 'Overview',
  kitchen: 'Kitchen',
  crew: 'Crew',
  decoder: 'Decoder',
};

const CLUB_TAB_LABELS: Record<string, string> = {
  overview: 'Today',
  kitchen: 'Kitchen',
  events: 'Events',
  crew: 'Crew',
};

const tabClass = (active: boolean) =>
  cn(
    'press relative flex min-h-14 min-w-0 cursor-pointer flex-col items-center justify-center gap-1 text-[11px] font-semibold',
    // A tomato tab marker as well as colour, so the active route is not shown by colour alone
    'before:absolute before:top-0 before:h-[3px] before:w-8 before:rounded-b-[3px] before:transition-transform before:duration-150',
    active
      ? 'text-[#292827] before:bg-[#C83E32]'
      : 'text-[#54514C] before:scale-x-0 before:bg-[#C83E32]',
  );

/** Brand bar on top and thumb-reachable navigation at the bottom, for phones and tablets. */
export function BottomNavigation() {
  const { mobileNavOpen, setMobileNavOpen } = useWorkspaceStore();
  const workspace = useKitchenStore((state) => state.workspace);
  const { pathname } = useLocation();
  const inClub = useClub() !== null;
  const items = useNavItems();
  const labels = inClub ? CLUB_TAB_LABELS : TAB_LABELS;
  const TABS = items.filter((item) => item.id in labels);
  const MORE = items.filter((item) => !(item.id in labels));
  const [reportOpen, setReportOpen] = useState(false);
  const moreActive = MORE.some((item) => pathname.startsWith(item.path));

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname, setMobileNavOpen]);

  return (
    <>
      <header className="flex items-center justify-between gap-3 border-b border-[#292827]/15 bg-[#FAF6EC] px-4 pt-[max(0.25rem,env(safe-area-inset-top))] pb-1 lg:hidden">
        <Link
          to="/"
          aria-label="Return to ORDER UP landing page"
          className="tap inline-flex items-center"
        >
          <BrandMark size="sm" />
        </Link>
        <span className="min-w-0 truncate rounded-[3px] border border-[#292827]/20 bg-[#EAE0C8] px-2 py-0.5 font-mono text-[11px]">
          {workspace.name}
        </span>
      </header>

      <nav
        aria-label="Quick navigation"
        className="bottom-nav no-print fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[#292827] bg-[#FAF6EC] px-1 pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {TABS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.id}
              to={item.path}
              end={item.end}
              aria-label={`Go to ${labels[item.id]}${item.waiting ? `, ${item.waiting} for you` : ''}`}
              className={({ isActive }) => tabClass(isActive)}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              {labels[item.id]}
            </NavLink>
          );
        })}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={mobileNavOpen}
          aria-label="More kitchen sections"
          onClick={() => setMobileNavOpen(true)}
          className={tabClass(moreActive)}
        >
          <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
          More
        </button>
      </nav>

      <Modal
        open={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        title="More in the Kitchen"
        subtitle={workspace.name}
        maxWidthClass="max-w-md"
      >
        <nav aria-label="More sections" className="space-y-2">
          {MORE.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.id}
                to={item.path}
                onClick={() => setMobileNavOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'press flex min-h-14 items-center gap-3 rounded-[6px] border px-3.5 py-2',
                    isActive
                      ? 'border-[#292827] bg-[#292827] text-[#F5EEDC]'
                      : 'border-[#292827]/20 bg-[#F5EEDC]',
                  )
                }
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{item.label}</span>
                  <span className="block text-xs opacity-80">{item.description}</span>
                </span>
              </NavLink>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              setReportOpen(true);
            }}
            className="press flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-[6px] border border-[#292827]/20 bg-[#F5EEDC] px-3.5 py-2 text-left"
          >
            <FileText className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>
              <span className="block text-sm font-semibold">Z-Report</span>
              <span className="block text-xs opacity-80">Shift summary for every project</span>
            </span>
          </button>
          {(inClub || sharedKitchensOn) && (
            <Link
              to="/clubs"
              className="flex min-h-12 items-center justify-center text-sm font-medium text-[#B03227]"
            >
              {inClub ? 'Your clubs and account' : 'Open your own club'}
            </Link>
          )}
          <Link
            to="/"
            className="flex min-h-12 items-center justify-center gap-1.5 text-sm font-medium text-[#292827]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to story
          </Link>
        </nav>
      </Modal>

      <ZReportModal open={reportOpen} onClose={() => setReportOpen(false)} project={null} />
    </>
  );
}
