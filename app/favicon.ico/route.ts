export function GET() {
  return new Response(null, {
    status: 307,
    headers: {
      location: '/icon.svg',
      'cache-control': 'public, max-age=86400',
    },
  });
}
