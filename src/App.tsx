import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { Toaster } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { ScrollManager } from '@/components/layout/ScrollManager';
import { LandingPage } from '@/pages/LandingPage';
import { OverviewPage } from '@/pages/app/OverviewPage';
import { KitchenPage } from '@/pages/app/KitchenPage';
import { CrewPage } from '@/pages/app/CrewPage';
import { IntelligencePage } from '@/pages/app/IntelligencePage';
import { DecoderPage } from '@/pages/app/DecoderPage';
import { SettingsPage } from '@/pages/app/SettingsPage';
import { useIsCompact } from '@/hooks/useMediaQuery';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/app" element={<AppShell />}>
        <Route index element={<OverviewPage />} />
        <Route path="kitchen" element={<KitchenPage />} />
        <Route path="crew" element={<CrewPage />} />
        <Route path="intelligence" element={<IntelligencePage />} />
        <Route path="decoder" element={<DecoderPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  const compact = useIsCompact();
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
              fontFamily: 'Inter, sans-serif',
            },
          }}
        />
      </BrowserRouter>
    </MotionConfig>
  );
}
