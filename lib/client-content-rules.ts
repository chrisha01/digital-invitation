'use client';

/** Ask once per identity and rules version. The server records the decision. */
export async function ensureContentRules(invitationId?: string, headers: Record<string, string> = {}): Promise<boolean> {
  const response = await fetch('/api/content-rules' + (invitationId ? '?invitationId=' + encodeURIComponent(invitationId) : ''), {
    headers, cache: 'no-store',
  });
  const state = await response.json().catch(() => null) as { version?: string; accepted?: boolean; error?: string } | null;
  if (!response.ok || !state?.version) throw new Error(state?.error || 'Could not load content rules.');
  if (state.accepted) return true;

  return new Promise<boolean>((resolve, reject) => {
    const dialog = document.createElement('dialog');
    dialog.setAttribute('aria-label', 'Content rules');
    Object.assign(dialog.style, { maxWidth: 'min(420px, 90vw)', border: '1px solid #d8cbbb', borderRadius: '18px',
      padding: '24px', background: '#fffaf4', color: '#26221e', fontFamily: 'inherit' });
    const title = document.createElement('h2'); title.textContent = 'Before you share';
    const text = document.createElement('p');
    text.textContent = 'Keep Gatherly respectful. Do not share abusive, hateful, sexually explicit, exploitative, illegal or privacy-violating content.';
    const link = document.createElement('a'); link.href = '/terms'; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = 'Read the terms of use';
    const actions = document.createElement('div'); Object.assign(actions.style, { display: 'flex', gap: '12px', marginTop: '20px', flexWrap: 'wrap' });
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.textContent = 'Cancel';
    const accept = document.createElement('button'); accept.type = 'button'; accept.textContent = 'Accept and continue';
    for (const button of [cancel, accept]) Object.assign(button.style, { padding: '10px 16px', borderRadius: '20px', cursor: 'pointer' });
    const error = document.createElement('p'); error.setAttribute('role', 'alert');
    let finished = false;
    const finish = (value: boolean) => { if (finished) return; finished = true; dialog.close(); dialog.remove(); resolve(value); };
    cancel.onclick = () => finish(false);
    dialog.addEventListener('cancel', event => { event.preventDefault(); finish(false); });
    accept.onclick = async () => {
      accept.disabled = true; cancel.disabled = true; error.textContent = '';
      try {
        const result = await fetch('/api/content-rules', { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ invitationId, version: state.version, accepted: true }) });
        const body = await result.json().catch(() => null) as { error?: string } | null;
        if (!result.ok) throw new Error(body?.error || 'Could not save your acceptance.');
        finish(true);
      } catch (problem) {
        error.textContent = problem instanceof Error ? problem.message : 'Could not save your acceptance.';
        accept.disabled = false; cancel.disabled = false;
      }
    };
    actions.append(cancel, accept); dialog.append(title, text, link, actions, error); document.body.append(dialog);
    try { dialog.showModal(); } catch (problem) { dialog.remove(); reject(problem); }
  });
}
