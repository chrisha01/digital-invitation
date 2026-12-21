'use client';

import { useState } from 'react';
import type { EventSuggestion } from '@/lib/ai-event';

const labels: [keyof EventSuggestion, string][] = [
  ['title', 'Event title'], ['occasion', 'Occasion'], ['description', 'Invitation wording'],
  ['location', 'Location'], ['startsAtLocal', 'Date and time'], ['dressCode', 'Dress code'], ['giftNote', 'Gift note'],
];

export default function EventAssist({ timeZone, onApply, designs }: {
  timeZone: string; onApply: (suggestion: EventSuggestion) => void;
  designs?: { slug: string; name: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [suggestion, setSuggestion] = useState<EventSuggestion | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [applied, setApplied] = useState(false);
  const [consent, setConsent] = useState(false);

  async function generate() {
    if (busy || !consent || prompt.trim().length < 8) return;
    setBusy(true); setError(''); setApplied(false);
    try {
      const response = await fetch('/api/ai/event-suggestion', { method: 'POST',
        headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: prompt.trim(), timeZone, aiConsent: true }) });
      const data = await response.json() as { suggestion?: EventSuggestion; error?: string };
      if (!response.ok || !data.suggestion) throw new Error(data.error || 'AI Assist is unavailable.');
      setSuggestion(data.suggestion);
    } catch (problem) { setError(problem instanceof Error ? problem.message : 'AI Assist is unavailable.'); }
    finally { setBusy(false); }
  }

  return <section className="event-assist" aria-label="AI event assistant">
    <button type="button" className="event-assist-trigger" aria-expanded={open} onClick={() => setOpen(!open)}>
      <span className="event-assist-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
        <path d="M11 2.5c.9 5 2.9 7 7.5 8-4.6 1-6.6 3.1-7.5 8-.9-4.9-2.9-7-7.5-8 4.6-1 6.6-3 7.5-8Z" />
        <path d="M19 15c.4 2.2 1.3 3.1 3.3 3.5-2 .5-2.9 1.4-3.3 3.5-.4-2.1-1.3-3-3.3-3.5 2-.4 2.9-1.3 3.3-3.5Z" />
      </svg></span>
      <span><strong>Draft with AI</strong><small>Turn a short brief into editable details</small></span>
      <span className="event-assist-chevron" aria-hidden="true">{open ? '−' : '+'}</span>
    </button>
    {open && <div className="event-assist-panel">
      <label>Describe your event
        <textarea className="input" value={prompt} maxLength={1500} onChange={event => { setPrompt(event.target.value); setApplied(false); }}
          placeholder="A relaxed birthday dinner with a garden theme…" />
      </label>
      <p className="m-meta">Sent to Google Gemini. Avoid names, private addresses and sensitive information.</p>
      <label><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} /> I agree to send this brief and my time zone to Google Gemini.</label>
      <button type="button" className="btn btn-primary" disabled={busy || !consent || prompt.trim().length < 8} onClick={() => void generate()}>
        {busy ? 'Preparing suggestions…' : 'Suggest details'}
      </button>
      {error && <p role="alert" className="m-error">{error}</p>}
      {suggestion && <div className="event-assist-review">
        <h3>Review suggestions</h3>
        {labels.map(([key, label]) => <label key={key}>{label}
          {key === 'description' || key === 'giftNote' ? <textarea className="input" value={suggestion[key]} maxLength={key === 'description' ? 1000 : 500}
            onChange={event => { setSuggestion({ ...suggestion, [key]: event.target.value }); setApplied(false); }} /> :
            <input className="input" type={key === 'startsAtLocal' ? 'datetime-local' : 'text'} value={suggestion[key]}
              onChange={event => { setSuggestion({ ...suggestion, [key]: event.target.value }); setApplied(false); }} />}
        </label>)}
        {designs && <label>Suggested design<select className="input" value={suggestion.design}
          onChange={event => setSuggestion({ ...suggestion, design: event.target.value })}>
          <option value="">Keep current design</option>{designs.map(item => <option key={item.slug} value={item.slug}>{item.name}</option>)}
        </select></label>}
        {!designs && suggestion.design && <p className="m-meta">Suggested design · {suggestion.design.replaceAll('-', ' ')}</p>}
        <button type="button" className="btn btn-ghost" disabled={!suggestion.title.trim() || applied}
          onClick={() => { onApply(suggestion); setApplied(true); }}>{applied ? 'Applied to setup' : 'Apply to setup'}</button>
      </div>}
    </div>}
  </section>;
}
