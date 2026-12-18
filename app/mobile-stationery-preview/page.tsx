import type { Metadata } from 'next';
import DesignFonts from '@/components/DesignFonts';
import { DESIGNS } from '@/lib/designs';
import StationeryBridge from './stationery-bridge';

export const metadata: Metadata = {
  title: 'Stationery preview',
  robots: { index: false, follow: false },
};

export default async function MobileStationeryPreviewPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const requested = process.env.NODE_ENV === 'development' ? (await searchParams).sample : undefined;
  const sample = typeof requested === 'string' && DESIGNS.some(design => design.slug === requested) ? requested : undefined;
  return <>
    <DesignFonts />
    <StationeryBridge sample={sample} />
  </>;
}
