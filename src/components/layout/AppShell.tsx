import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { MobileNavigation } from './MobileNavigation';

export function AppShell() {
  return (
    <div className="min-h-screen bg-[#F5EEDC] text-[#292827] flex flex-col lg:flex-row">
      <Sidebar />
      <MobileNavigation />
      <main className="flex-1 min-w-0">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-10 py-6 sm:py-8 lg:py-10">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
