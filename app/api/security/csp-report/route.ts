import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

/** Accept only small browser reports and log directive names, never URLs or samples. */
export async function POST(request: Request) {
  if (!(await rateLimit('csp-report-global', 120, 60_000)).ok) return new Response(null, { status: 429 });
  const reader = request.body?.getReader();
  if (!reader) return new Response(null, { status: 400 });
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 8192) {
        await reader.cancel();
        return new Response(null, { status: 413 });
      }
      chunks.push(Buffer.from(value));
    }
    const report = JSON.parse(Buffer.concat(chunks).toString('utf8'))?.['csp-report'];
    const directive = report?.['effective-directive'];
    if (typeof directive === 'string' && /^[a-z-]{1,60}$/.test(directive)) {
      console.warn('csp_report', { directive });
    }
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 400 });
  } finally {
    reader.releaseLock();
  }
}
