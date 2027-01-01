import { useEffect, useRef, type ReactNode } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import { useHolidayLoader } from '@/hooks/useSchedule';
import { paper } from '@/utils/motion';
import { Sidebar } from './Sidebar';
import { BottomNavigation } from './BottomNavigation';
import { RecoveryNotice } from './RecoveryNotice';
import { SaveProblemNotice } from './SaveProblemNotice';

/** `notice` is what the place around the kitchen has to say, such as a club that went offline. */
export function AppShell({ notice }: { notice?: ReactNode }) {
  const { pathname } = useLocation();
  useHolidayLoader();
  // Pages slide in when moving between stations, not on the first load
  const hasNavigated = useRef(false);
  useEffect(() => {
    hasNavigated.current = true;
  }, []);

  return (
    <div className="paper-canvas min-h-dvh text-[#292827] flex flex-col lg:flex-row">
      <Sidebar />
      <BottomNavigation />
      <main className="flex-1 min-w-0">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-10 pt-5 sm:pt-8 lg:pt-10 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-10">
          <RecoveryNotice />
          <SaveProblemNotice />
          {notice}
          <motion.div
            key={pathname}
            initial={hasNavigated.current ? { opacity: 0, y: 8 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={paper}
          >
            <Outlet />
          </motion.div>
        </div>
      </main>
    </div>
  );
}
