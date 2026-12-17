import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { sniffImageType } from './storage';

/** Only public IPv4 destinations are eligible for a preview. */
function publicAddress(address: string): boolean {
  if (isIP(address) !== 4) return false;
  const [a, b, c] = address.split('.').map(Number);
  return a > 0 && a < 224 && a !== 10 && a !== 127 &&
    !(a === 100 && b >= 64 && b <= 127) && !(a === 169 && b === 254) &&
    !(a === 172 && b >= 16 && b <= 31) && !(a === 192 && (b === 0 || b === 168 || (b === 88 && c === 99))) &&
    !(a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) &&
    !(a === 203 && b === 0 && c === 113);
}

async function fetchPublic(url: URL, limit: number, signal: AbortSignal, redirects = 0, truncate = false): Promise<{
  url: URL; type: string; bytes: Buffer;
}> {
  if (redirects > 3 || !['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      (url.port && url.port !== (url.protocol === 'https:' ? '443' : '80')) ||
      url.hostname.startsWith('[')) throw new Error('Unsupported URL');
  signal.throwIfAborted();
  const addresses = await Promise.race([
    lookup(url.hostname, { family: 4, all: true }),
    new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(new Error('Preview timed out')), { once: true })),
  ]);
  if (!addresses.length || addresses.some(item => !publicAddress(item.address))) throw new Error('Non-public destination');
  const address = addresses[0].address;
  const result = await new Promise<{ location?: string; type: string; bytes: Buffer }>((resolve, reject) => {
    const request = (url.protocol === 'https:' ? httpsRequest : httpRequest)(url, {
      signal,
      lookup: (_host, _options, callback) => callback(null, address, 4),
      headers: { 'User-Agent': 'GatherlyLinkPreview/1.0', Accept: '*/*', 'Accept-Encoding': 'identity' },
    }, response => {
      const status = response.statusCode ?? 0;
      if ([301, 302, 303, 307, 308].includes(status) && response.headers.location) {
        response.destroy(); resolve({ location: response.headers.location, type: '', bytes: Buffer.alloc(0) }); return;
      }
      if (status !== 200 || (response.headers['content-encoding'] && response.headers['content-encoding'] !== 'identity')) {
        response.destroy(); reject(new Error('Page unavailable')); return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      response.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > limit) {
          if (truncate) resolve({ type: String(response.headers['content-type'] ?? '').split(';')[0].toLowerCase(),
            bytes: Buffer.concat([...chunks, chunk.subarray(0, limit - (size - chunk.length))]) });
          else reject(new Error('Response too large'));
          response.destroy();
        }
        else chunks.push(chunk);
      });
      response.on('end', () => resolve({ type: String(response.headers['content-type'] ?? '').split(';')[0].toLowerCase(), bytes: Buffer.concat(chunks) }));
      response.on('error', reject);
    });
    request.on('error', reject);
    request.end();
  });
  return result.location ? fetchPublic(new URL(result.location, url), limit, signal, redirects + 1, truncate)
    : { url, type: result.type, bytes: result.bytes };
}

function textValue(value: string): string {
  const entities: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
  return value.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (full, entity: string) => {
    if (entity[0] !== '#') return entities[entity.toLowerCase()] ?? full;
    const code = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
  }).replace(/\s+/g, ' ').trim();
}

/** Shopee product slugs can supply a readable fallback when its crawler is blocked. */
function shopeeFallback(url: URL) {
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !/^shopee\.(?:ph|sg|com\.my|co\.id|co\.th|vn|tw|com\.br)$/i.test(url.hostname)) return null;
  const match = /^\/(.+)-i\.\d+\.\d+\/?$/.exec(url.pathname);
  if (!match) return null;
  let title: string;
  try { title = decodeURIComponent(match[1]).replace(/-+/g, ' ').trim().slice(0, 100); }
  catch { return null; }
  return title ? { title, siteName: 'Shopee', imageUnavailable: true as const } : null;
}

/** Fetch a user-selected image through the same public-address checks as previews. */
export async function giftPreviewImage(input: string): Promise<string> {
  const photo = await fetchPublic(new URL(input), 3_000_000, AbortSignal.timeout(9000));
  const type = sniffImageType(photo.bytes);
  if (!type) throw new Error('The link does not point to a supported image');
  return `data:${type};base64,${photo.bytes.toString('base64')}`;
}

/** Fetch metadata and an optional bounded image, pinning DNS on every hop. */
export async function giftLinkPreview(input: string) {
  const signal = AbortSignal.timeout(9000);
  const url = new URL(input);
  let page: Awaited<ReturnType<typeof fetchPublic>>;
  try { page = await fetchPublic(url, 512_000, signal, 0, true); }
  catch (error) {
    const fallback = shopeeFallback(url);
    if (fallback) return fallback;
    throw error;
  }
  if (!['text/html', 'application/xhtml+xml'].includes(page.type)) throw new Error('Not a web page');
  const html = page.bytes.toString('utf8');
  const meta = new Map<string, string>();
  for (const tag of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = new Map<string, string>();
    for (const attr of tag[0].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
      attrs.set(attr[1].toLowerCase(), textValue(attr[2] ?? attr[3] ?? attr[4] ?? ''));
    }
    const key = (attrs.get('property') ?? attrs.get('name'))?.toLowerCase();
    if (key && attrs.get('content') && !meta.has(key)) meta.set(key, attrs.get('content')!);
  }
  if (!meta.get('og:title') && !meta.get('twitter:title') && !/<title\b/i.test(html)) {
    const fallback = shopeeFallback(page.url);
    if (fallback) return fallback;
    throw new Error('No page metadata available');
  }
  const title = (meta.get('og:title') || meta.get('twitter:title') || textValue(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '') || page.url.hostname).slice(0, 100);
  const siteName = (meta.get('og:site_name') || page.url.hostname.replace(/^www\./, '')).slice(0, 80);
  let imageData: string | undefined;
  const image = meta.get('og:image:secure_url') || meta.get('og:image') || meta.get('twitter:image');
  if (image) {
    try {
      const photo = await fetchPublic(new URL(image, page.url), 1_000_000, signal);
      const type = sniffImageType(photo.bytes);
      if (type) imageData = `data:${type};base64,${photo.bytes.toString('base64')}`;
    } catch { /* Some stores block image requests. Text remains useful. */ }
  }
  return { title, siteName, ...(imageData ? { imageData } : {}) };
}
