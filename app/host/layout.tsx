import type { Metadata } from 'next';
import type { ReactNode } from 'react';

// Host tools are per-invitation and behind sign-in; keep them out of the index.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function HostLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
