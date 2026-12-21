import type { Metadata } from 'next';
import GoogleReturn from './GoogleReturn';

export const metadata: Metadata = { title: 'Return to Gatherly', robots: { index: false, follow: false } };

export default function GoogleReturnPage() {
  return <GoogleReturn />;
}
