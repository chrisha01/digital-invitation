import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { readLocalOutbox } from '@/lib/dev-outbox';

export const dynamic = 'force-dynamic';

export default async function DevelopmentInboxPage() {
  if (process.env.NODE_ENV !== 'development') notFound();
  const host = (await headers()).get('host')?.split(':')[0]?.toLowerCase();
  if (!['localhost', '127.0.0.1', '[::1]', '::1'].includes(host ?? '')) notFound();

  const messages = await readLocalOutbox();
  return (
    <main className="mx-auto min-h-screen max-w-4xl px-5 py-10 text-stone-900">
      <header className="mb-8 border-b border-stone-200 pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-stone-500">Local development only</p>
        <h1 className="mt-2 text-3xl font-serif">Message inbox</h1>
        <p className="mt-2 text-sm text-stone-600">Emails and texts are captured here; nothing is sent to real recipients.</p>
      </header>
      {messages.length === 0 ? (
        <p className="rounded-2xl border border-stone-200 bg-white p-6 text-sm text-stone-600">No local messages yet.</p>
      ) : (
        <ol className="space-y-4">
          {messages.map((message) => (
            <li key={`${message.kind}-${message.id}`} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-semibold">{message.subject || (message.kind === 'sms' ? 'Text message' : 'Email')}</h2>
                <time className="text-xs text-stone-500">{new Date(message.createdAt).toLocaleString()}</time>
              </div>
              <p className="mt-2 text-sm text-stone-600">{message.kind.toUpperCase()} · To: {message.to} · From: {message.from}</p>
              <pre className="mt-4 whitespace-pre-wrap break-words rounded-xl bg-stone-50 p-4 text-sm leading-relaxed">{message.text}</pre>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}
