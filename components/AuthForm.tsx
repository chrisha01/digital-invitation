'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { authPageHref, checkoutPlanFromDestination } from '@/lib/auth-destination';
import { requestCheckout } from '@/lib/checkout-client';
import { PLAN_LABELS } from '@/lib/plan-caps';

type Mode = 'signin' | 'signup';

/**
 * What the page says depends on why they were sent here: someone who pressed
 * "Create an invitation" should not be told "welcome back".
 */
function introCopy(next: string, mode: Mode): { title: string; sub: string } {
  const plan = checkoutPlanFromDestination(next);
  if (plan) {
    return {
      title: `${mode === 'signup' ? 'Create an account' : 'Sign in'} to continue to ${PLAN_LABELS[plan]} checkout`,
      sub: 'You can review the total on Polar before you pay.',
    };
  }
  if (mode === 'signup') {
    return next.startsWith('/create')
      ? {
          title: 'Start your invitation',
          sub: 'Make an account to continue with your invitation. Nothing is sent until you share it.',
        }
      : {
          title: 'Make an account',
          sub: 'One account keeps your invitations, replies and seating plans together.',
        };
  }
  if (next.startsWith('/create')) {
    return {
      title: 'Sign in to your invitation',
      sub: 'Sign in and the card you were starting is waiting for you.',
    };
  }
  if (next.startsWith('/app/account?paid=1&checkout_id=')) {
    return { title: 'Sign in to check your payment', sub: 'Use the account you used to open checkout.' };
  }
  if (next.startsWith('/app')) {
    return { title: 'Sign in', sub: 'Your invitations, guests and replies are in the app.' };
  }
  return {
    title: 'Welcome back',
    sub: 'Your invitations, guest lists and seating plans are waiting.',
  };
}

export default function AuthForm({
  next,
  google,
  googleFailed,
}: {
  next: string;
  google: boolean;
  googleFailed?: string;
}) {
  const router = useRouter();
  // Arriving from "Create an invitation" means they came here to start one, so
  // the form opens on sign-up with a reason rather than a welcome back.
  const [mode, setMode] = useState<Mode>(() => (next.startsWith('/create') ? 'signup' : 'signin'));
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Set once signing up needs the address confirmed; nothing signs in until
  // the emailed link is opened, so the form is replaced by what to do next.
  const [verifyFor, setVerifyFor] = useState<{ email: string; sent: boolean } | null>(null);
  const [resent, setResent] = useState(false);
  const intro = introCopy(next, mode);
  // Two boxes catch a mistyped password on sign-up, before the account is
  // made; the check waits until something is typed in the second box.
  const mismatch = mode === 'signup' && confirm.length > 0 && confirm !== password;

  async function resendConfirmation(target: string) {
    setError(null);
    setResent(false);
    try {
      const res = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: target, next }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error ?? 'That did not work. Please try again.');
        return;
      }
      setResent(true);
    } catch {
      setError('Network problem — please try again.');
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (mode === 'signup' && password !== confirm) {
      setError('Those passwords are not the same. Type the same one in both boxes.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(
          mode === 'signup' ? { name, email, password, next } : { email, password },
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        // An unconfirmed account is refused with this code so the form can say
        // how to finish instead of blaming the password.
        if (data?.code === 'unverified') {
          setVerifyFor({ email: typeof data.email === 'string' ? data.email : email, sent: false });
          setError(data?.error ?? 'Confirm your email address first.');
          return;
        }
        setError(data?.error ?? 'That did not work. Please try again.');
        return;
      }
      if (mode === 'signup' && data?.verification === 'sent') {
        setVerifyFor({ email, sent: true });
        return;
      }
      if (mode === 'signup' && data?.verification === 'failed') {
        setVerifyFor({ email, sent: false });
        return;
      }
      const plan = checkoutPlanFromDestination(next);
      if (plan) {
        const checkout = await requestCheckout(plan);
        if ('url' in checkout) {
          window.location.replace(checkout.url);
          return;
        }
        router.replace(`${next}?retry=1`);
      } else {
        router.replace(next);
      }
      router.refresh();
    } catch {
      setError('Network problem — please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (verifyFor) {
    return (
      <div className="auth-card">
        <h1>{verifyFor.sent ? 'Check your email' : 'Confirm your email'}</h1>
        <p className="muted small">
          {verifyFor.sent
            ? `We sent a confirmation link to ${verifyFor.email}. The link works once and expires in 24 hours.`
            : `The confirmation email for ${verifyFor.email} was not sent, or has not been opened yet. We can send another link.`}
        </p>
        {resent ? (
          <p className="muted small" role="status">
            Another link is on its way. Check the inbox and the spam folder.
          </p>
        ) : null}
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        <button
          type="button"
          className="btn btn-primary btn-wide"
          onClick={() => resendConfirmation(verifyFor.email)}
        >
          Send the link again
        </button>
        <a className="muted small" href={authPageHref('/signin', next)}>
          Back to sign in
        </a>
      </div>
    );
  }

  return (
    <form className="auth-card" onSubmit={submit}>
      <h1>{intro.title}</h1>
      <p className="muted small">{intro.sub}</p>

      {google ? (
        <>
          <a className="btn btn-ghost btn-wide" href={`/api/auth/google?${new URLSearchParams({ next })}`}>
            <svg
              className="google-mark"
              viewBox="0 0 18 18"
              width="18"
              height="18"
              aria-hidden="true"
              focusable="false"
            >
              <path
                fill="#4285f4"
                d="M17.64 9.2c0-.63-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.91c1.7-1.57 2.69-3.88 2.69-6.62z"
              />
              <path
                fill="#34a853"
                d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.91-2.26c-.81.54-1.84.86-3.05.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18z"
              />
              <path
                fill="#fbbc05"
                d="M3.96 10.71a5.41 5.41 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l3-2.33z"
              />
              <path
                fill="#ea4335"
                d="M9 3.58c1.32 0 2.51.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58z"
              />
            </svg>
            Continue with Google
          </a>
          <p className="muted small">or use your email and password</p>
        </>
      ) : null}

      {googleFailed ? (
        <p className="form-error" role="alert">
          {googleFailed === 'unavailable'
            ? 'Google sign-in is not set up on this server. Use your email and password.'
            : googleFailed === 'taken'
              ? 'That Google account belongs to a different person on Gatherly. Sign in with its password instead.'
              : 'Google sign-in did not finish. Try again, or use your email and password.'}
        </p>
      ) : null}

      <div className="seg seg-wrap auth-tabs">
        <button
          type="button"
          className={mode === 'signin' ? 'is-on' : ''}
          onClick={() => {
            setMode('signin');
            setConfirm('');
            setError(null);
          }}
        >
          Sign in
        </button>
        <button
          type="button"
          className={mode === 'signup' ? 'is-on' : ''}
          onClick={() => {
            setMode('signup');
            setConfirm('');
            setError(null);
          }}
        >
          Create account
        </button>
      </div>

      {mode === 'signup' ? (
        <label className="field">
          <span className="field-label">Your name</span>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            required
          />
        </label>
      ) : null}

      <label className="field">
        <span className="field-label">Email</span>
        <input
          className="input"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
          id="email"
          name="email"
        />
      </label>

      <label className="field">
        <span className="field-label">Password</span>
        <input
          className="input"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          minLength={mode === 'signup' ? 8 : undefined}
          required
          id="password"
          name="password"
        />
        {mode === 'signup' ? (
          <span className="field-hint">At least 8 characters.</span>
        ) : null}
      </label>

      {mode === 'signup' ? (
        <label className="field">
          <span className="field-label">Verify password</span>
          <input
            className="input"
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
            id="confirm-password"
            name="confirm-password"
            aria-invalid={mismatch}
            aria-describedby={mismatch ? 'confirm-password-hint' : undefined}
          />
          {mismatch ? (
            <span className="field-hint is-error" id="confirm-password-hint">
              Both boxes need the same password.
            </span>
          ) : null}
        </label>
      ) : null}

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      {mode === 'signin' ? (
        <a className="muted small auth-forgot" href={authPageHref('/reset', next)}>
          Forgot your password?
        </a>
      ) : null}

      <button className="btn btn-primary btn-wide" disabled={busy}>
        {busy ? 'Continuing…' : mode === 'signin' ? 'Sign in' : 'Create account'}
      </button>
    </form>
  );
}
