'use client';

import { useEffect, useRef, useState } from 'react';

export default function GoogleReturn() {
  const [code, setCode] = useState('');
  const [ready, setReady] = useState(false);
  const [copied, setCopied] = useState(false);
  const initialized = useRef(false);
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    const params = new URLSearchParams(window.location.hash.slice(1));
    setCode(params.get('code') || '');
    window.history.replaceState(null, '', window.location.pathname);
    setReady(true);
  }, []);

  async function copy() {
    try { await navigator.clipboard.writeText(code); setCopied(true); }
    catch { setCopied(false); }
  }

  return <main style={{ maxWidth: 480, margin: '12vh auto', padding: 24 }}>
    <h1>Return to Gatherly</h1>
    {!ready ? <p>Preparing your sign-in…</p> : code ? <>
      <p>Copy this temporary code, return to Gatherly, and paste it into the Google sign-in field.</p>
      <button type="button" className="btn btn-primary" onClick={() => void copy()}>{copied ? 'Copied' : 'Copy sign-in code'}</button>
      <p role="status">{copied ? 'Code copied. Return to the app.' : 'You can also select and copy the code below.'}</p>
      <textarea aria-label="Temporary sign-in code" readOnly value={code} onFocus={event => event.currentTarget.select()}
        style={{ width: '100%', minHeight: 90 }} />
      <p>Keep this code private. It expires in five minutes.</p>
    </> : <p>Sign-in could not be completed. Return to Gatherly and try again.</p>}
  </main>;
}
