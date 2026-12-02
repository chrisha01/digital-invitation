import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { adminAccess } from '@/lib/admin-access';
import { authPageHref } from '@/lib/auth-destination';
import AdminMfaForm from './AdminMfaForm';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Admin verification',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function AdminUnlockPage() {
  const access = await adminAccess();
  switch (access.status) {
    case 'disabled':
    case 'forbidden': notFound();
    case 'signed-out': redirect(authPageHref('/signin', '/admin'));
    case 'authorized': redirect('/admin');
    case 'mfa-required':
      return <main className="auth-main"><AdminMfaForm /></main>;
  }
}
