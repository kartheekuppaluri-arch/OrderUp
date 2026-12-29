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
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ScrollManager />
        <AppRoutes />
        <Toaster
          position="bottom-right"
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
