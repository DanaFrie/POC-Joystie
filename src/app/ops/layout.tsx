import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'תפעול ג׳ויסטי',
};

export default function OpsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
