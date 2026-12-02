import { ImageResponse } from 'next/og';
import { sampleInvitation } from '@/lib/sample-invitation';

export const dynamic = 'force-static';

export function GET() {
  const { event, page } = sampleInvitation;
  return new ImageResponse(
    (
      <div style={{ display: 'flex', width: '100%', height: '100%', padding: 36, background: page.background, color: page.text }}>
        <div style={{
          display: 'flex', flex: 1, flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          border: `2px solid ${page.accent}`, gap: 18,
        }}>
          <span style={{ fontSize: 28, letterSpacing: '0.18em' }}>GATHERLY · SAMPLE INVITATION</span>
          <span style={{ fontSize: 76, fontWeight: 700 }}>{event.title}</span>
          <span style={{ fontSize: 36 }}>Open the envelope and try a practice RSVP</span>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
