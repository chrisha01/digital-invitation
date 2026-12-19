import type { ReactNode } from 'react';
import AppTabs from '@/components/app/AppTabs';
import NavIndicator from '@/components/app/NavIndicator';
import FloatingHostNotification from '@/components/app/FloatingHostNotification';
import NotificationPopover from '@/components/app/NotificationPopover';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Your invitations',
  // Everything under /app is behind sign-in; none of it belongs in an index.
  robots: { index: false, follow: false },
};

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="m-app">
      <AppTabs desktop />
      <div className="m-body">
        <div className="m-scroll">{children}</div>
        <NavIndicator />
      </div>
      <AppTabs />
      <FloatingHostNotification />
      <NotificationPopover />
    </div>
  );
}
