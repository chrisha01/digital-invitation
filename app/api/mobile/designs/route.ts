import { NextResponse } from 'next/server';
import { DESIGNS } from '@/lib/designs';
import { mobileDesignCatalogEntry } from '@/lib/mobile-design';

/** The same public stationery catalog used by the web editor. */
export async function GET() {
  return NextResponse.json(
    { designs: DESIGNS.map(mobileDesignCatalogEntry) },
    { headers: { 'cache-control': 'public, max-age=300, stale-while-revalidate=3600' } },
  );
}
