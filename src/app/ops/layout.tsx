import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'ניהול דילים',
};

export default function OpsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
