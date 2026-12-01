import type { Metadata } from 'next';
import { OnboardingFunnelRoot } from '@/components/onboarding/OnboardingFunnelRoot';
import { FunnelViewport } from '@/components/ui/FunnelViewport';

export const metadata: Metadata = {
  title: 'סגירת דיל | Joystie',
  themeColor: '#092125',
  viewport: {
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
  },
};

export default function ChildDealRedeemLayout({ children }: { children: React.ReactNode }) {
  return (
    <OnboardingFunnelRoot>
      <FunnelViewport
        scaleMode="scroll"
        surface="dark"
        desktopScanPath="/child/deal-redeem"
        className="font-rubik text-v03-text-on-dark"
      >
        {children}
      </FunnelViewport>
    </OnboardingFunnelRoot>
  );
}
