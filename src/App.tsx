import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { Toaster } from 'sonner';
import { ScrollManager } from '@/components/layout/ScrollManager';
import { LandingPage } from '@/pages/LandingPage';
import { useIsCompact } from '@/hooks/useMediaQuery';
import { loadLater, usePreloadOnIntent } from '@/utils/loadLater';

/** Everything behind the front door. Visitors who only read the landing page never download it. */
export const DemoKitchen = loadLater(() =>
  import('@/pages/app/DemoKitchen').then((module) => module.DemoKitchen),
);

/** Sign-in, invitations and shared clubs. Also downloaded only when someone goes there. */
export const SharedKitchens = loadLater(() =>
  import('@/pages/club/SharedKitchens').then((module) => module.SharedKitchens),
);
const CLUB_PATHS = ['/sign-in', '/auth/confirm', '/join/:token', '/clubs', '/k/:slug/*', '/s/:address', '/ticket', '/door'];

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/app/*" element={<DemoKitchen />} />
      {CLUB_PATHS.map((path) => (
        <Route key={path} path={path} element={<SharedKitchens />} />
      ))}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  const compact = useIsCompact();
  usePreloadOnIntent('/app', DemoKitchen.preload);
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ScrollManager />
        <AppRoutes />
        <Toaster
          // Phones: at the top, clear of the navigation and of every primary action
          position={compact ? 'top-center' : 'bottom-right'}
          duration={compact ? 2600 : 4000}
          mobileOffset={{ top: 'max(0.5rem, env(safe-area-inset-top))' }}
          toastOptions={{
            style: {
              background: '#292827',
              color: '#F5EEDC',
              border: '1px solid #C83E32',
              fontFamily: 'var(--font-sans)',
            },
          }}
        />
      </BrowserRouter>
    </MotionConfig>
  );
}
