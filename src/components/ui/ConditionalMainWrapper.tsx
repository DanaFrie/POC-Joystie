'use client';

import { usePathname } from 'next/navigation';

export default function ConditionalMainWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  const isFullBleed =
    pathname === '/' ||
    pathname === '/en' ||
    pathname === '/about' ||
    pathname === '/en/about' ||
    pathname === '/consultant' ||
    pathname?.startsWith('/consultant/') ||
    pathname?.startsWith('/knowledge') ||
    pathname?.startsWith('/en/knowledge') ||
    pathname === '/onboarding' ||
    pathname?.startsWith('/onboarding/') ||
    pathname?.startsWith('/game') ||
    pathname === '/test' ||
    pathname?.startsWith('/test/') ||
    pathname === '/login' ||
    pathname?.startsWith('/login/') ||
    pathname === '/terms' ||
    pathname === '/privacy' ||
    pathname === '/help' ||
    pathname === '/dashboard' ||
    pathname?.startsWith('/dashboard/') ||
    pathname === '/ops';

  if (isFullBleed) {
    return <>{children}</>;
  }

  return (
    <main
      className="max-w-7xl mx-auto px-4 py-8 lg:px-8 lg:[&>*]:rounded-[20px] lg:rounded-[20px] rounded-none overflow-x-hidden"
      style={{ border: 'none', outline: 'none' }}
    >
      {children}
    </main>
  );
}
