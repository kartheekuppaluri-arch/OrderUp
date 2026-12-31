import { LandingNavbar } from '@/components/landing/LandingNavbar';
import { HeroSection } from '@/components/landing/HeroSection';
import { EditorialMarquee } from '@/components/landing/EditorialMarquee';
import { ChaosSection } from '@/components/landing/ChaosSection';
import { KitchenPreviewSection } from '@/components/landing/KitchenPreviewSection';
import { CrewSection } from '@/components/landing/CrewSection';
import { FrontOfHouseSection } from '@/components/landing/FrontOfHouseSection';
import { KitchenRushSection } from '@/components/landing/KitchenRushSection';
import { OrderStorySection } from '@/components/landing/OrderStorySection';
import { FinalCtaSection } from '@/components/landing/FinalCtaSection';
import { LandingFooter } from '@/components/landing/LandingFooter';

export function LandingPage() {
  return (
    <div className="paper-canvas min-h-dvh text-[#292827]">
      <LandingNavbar />
      <main>
        <HeroSection />
        <EditorialMarquee />
        <ChaosSection />
        <OrderStorySection />
        <KitchenPreviewSection />
        <CrewSection />
        <FrontOfHouseSection />
        <KitchenRushSection />
        <FinalCtaSection />
      </main>
      <LandingFooter />
    </div>
  );
}
