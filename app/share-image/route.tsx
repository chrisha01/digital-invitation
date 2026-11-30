import { ImageResponse } from 'next/og';

export const dynamic = 'force-static';

export function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          display: 'flex',
          width: '100%',
          height: '100%',
          padding: 32,
          background: '#211d18',
          color: '#f7f2e7',
        }}
      >
        <div
          style={{
            display: 'flex',
            flex: 1,
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            border: '2px solid #9a7b4f',
          }}
        >
          <svg width="88" height="64" viewBox="0 0 88 64" fill="none">
            <rect x="2" y="2" width="84" height="60" rx="6" stroke="#d9b478" strokeWidth="3" />
            <path d="M4 7l40 30L84 7M4 58l27-24m53 24L57 34" stroke="#d9b478" strokeWidth="3" />
          </svg>
          <div style={{ display: 'flex', marginTop: 22, fontSize: 100, fontWeight: 700 }}>
            Gatherly
          </div>
          <div style={{ display: 'flex', marginTop: 16, fontSize: 40, color: '#d9b478' }}>
            Online invitations with RSVP tracking
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
