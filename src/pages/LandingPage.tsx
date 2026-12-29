import { LandingNavbar } from '@/components/landing/LandingNavbar';
import { HeroSection } from '@/components/landing/HeroSection';
import { EditorialMarquee } from '@/components/landing/EditorialMarquee';
import { ChaosSection } from '@/components/landing/ChaosSection';
import { KitchenPreviewSection } from '@/components/landing/KitchenPreviewSection';
import { CrewSection } from '@/components/landing/CrewSection';
import { KitchenRushSection } from '@/components/landing/KitchenRushSection';
import { MessageDecoderSection } from '@/components/landing/MessageDecoderSection';
import { FinalCtaSection } from '@/components/landing/FinalCtaSection';
import { LandingFooter } from '@/components/landing/LandingFooter';

export function LandingPage() {
  return (
    <div className="min-h-screen bg-[#F5EEDC] text-[#292827]">
      <LandingNavbar />
      <main>
        <HeroSection />
        <EditorialMarquee />
        <ChaosSection />
        <KitchenPreviewSection />
        <CrewSection />
        <KitchenRushSection />
        <MessageDecoderSection />
        <FinalCtaSection />
      </main>
      <LandingFooter />
    </div>
  );
}
