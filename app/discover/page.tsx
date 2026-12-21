import type { Metadata } from 'next';
import Link from 'next/link';
import NearbyEvents from '@/components/NearbyEvents';
import GatherlyIcon from '@/components/GatherlyIcon';

export const metadata: Metadata = {
  title: 'Discover Public Events | Gatherly',
  description: 'Browse public gatherings and invitations, then filter by city or events near you.',
};

export default function DiscoverPage() {
  return (
    <main className="discover-page">
      <header className="discover-header">
        <Link href="/" className="discover-home"><GatherlyIcon name="back" size={17} /> Back to Gatherly</Link>
      </header>
      <NearbyEvents />
    </main>
  );
}
