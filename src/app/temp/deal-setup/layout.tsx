import type { Metadata } from 'next';
import { OnboardingFunnelRoot } from '@/components/onboarding/OnboardingFunnelRoot';
import { FunnelViewport } from '@/components/ui/FunnelViewport';

export const metadata: Metadata = {
  title: 'Temp · Deal setup review | Joystie',
  robots: { index: false, follow: false },
  themeColor: '#092125',
  viewport: {
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
  },
};

/** Temp UX review — same mobile scale + desktop gate as onboarding. */
export default function TempDealSetupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <OnboardingFunnelRoot>
      <FunnelViewport
        scaleMode="scroll"
        ignoreSafeArea
        surface="dark"
        desktopScanPath="/temp/deal-setup"
        className="font-rubik text-v03-text-on-dark"
      >
        {children}
      </FunnelViewport>
    </OnboardingFunnelRoot>
  );
}
