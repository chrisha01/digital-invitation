import { requireUser } from '@/lib/auth';
import NotificationsInbox from '@/components/app/NotificationsInbox';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Notifications' };

export default async function NotificationsPage() {
  await requireUser('/app/notifications');
  return <NotificationsInbox />;
}
