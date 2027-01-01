import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { OverviewPage } from './OverviewPage';
import { KitchenPage } from './KitchenPage';
import { CrewPage } from './CrewPage';
import { IntelligencePage } from './IntelligencePage';
import { DecoderPage } from './DecoderPage';
import { SettingsPage } from './SettingsPage';

/** The demo at /app: no login, kept in this browser. */
export function DemoKitchen() {
  return (
    <Routes>
      <Route element={<AppShell />}>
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
