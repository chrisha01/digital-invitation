import type { Metadata } from 'next';
import DeleteConfirmation from './confirmation';

export const metadata: Metadata = {
  title: 'Request account deletion',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function DeleteAccountPage() {
  return <DeleteConfirmation />;
}
