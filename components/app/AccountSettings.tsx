'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useState, type FormEvent, type ReactNode } from 'react';
import { IconLabel, type GatherlyIconName } from '@/components/GatherlyIcon';
import BlockedAccounts from '@/components/BlockedAccounts';
import styles from './AccountSettings.module.css';

export type AccountSettingsData = {
  name: string;
  email: string;
  emailVerified: boolean;
  googleLinked: boolean;
  appleLinked?: boolean;
  hasPassword: boolean;
  timeZone: string;
};

async function request(path: string, method: string, data: object) {
  const response = await fetch('/api/account/' + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(data),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || 'Something went wrong. Please try again.');
  return result;
}

function Section({ title, icon, description, children }: { title: string; icon: GatherlyIconName; description?: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <header className={styles.heading}>
        <h2><IconLabel name={icon}>{title}</IconLabel></h2>
        {description && <p>{description}</p>}
      </header>
      {children}
    </section>
  );
}

function Feedback({ message }: { message: { text: string; error: boolean } | null }) {
  return message ? <p className={message.error ? styles.error : styles.success} role={message.error ? 'alert' : 'status'}>{message.text}</p> : null;
}

function useAction() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      await action();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : 'Something went wrong.', error: true });
    } finally {
      setBusy(false);
    }
  }
  return { busy, message, setMessage, run };
}

export function AccountConfirmations({ emailToken, deleteToken }: { emailToken?: string; deleteToken?: string }) {
  const router = useRouter();
  const action = useAction();
  const [confirm, setConfirm] = useState('');
  const [finished, setFinished] = useState(false);
  if (!emailToken && !deleteToken) return null;
  async function confirmAction(event: FormEvent) {
    event.preventDefault();
    await action.run(async () => {
      if (deleteToken) {
        await request('delete', 'POST', { token: deleteToken, confirm });
        window.location.assign('/');
        return;
      }
      const result = await request('email/confirm', 'POST', { token: emailToken });
      setFinished(true);
      action.setMessage({ text: result.status === 'verify_new' ? 'Check your new email address for the verification link.' : 'Your email address has been updated.', error: false });
      router.refresh();
    });
  }
  return (
    <Section icon={deleteToken ? 'lock' : 'mail'} title={deleteToken ? 'Confirm account deletion' : 'Confirm email change'}>
      <form className={styles.form} onSubmit={confirmAction}>
        {deleteToken && <p className={styles.hint}>This permanently deletes your account, invitations you own and their photos. Payment receipts may be retained.</p>}
        {deleteToken && <label>Type DELETE to confirm<input className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" /></label>}
        {!finished && <button className="btn btn-primary" disabled={action.busy || Boolean(deleteToken && confirm !== 'DELETE')}>{deleteToken ? 'Delete account' : 'Confirm email change'}</button>}
        <Feedback message={action.message} />
        <button type="button" className="btn btn-ghost" onClick={() => router.replace('/app/account')}>Back to account</button>
      </form>
    </Section>
  );
}

export function AccountIdentity({ user }: { user: AccountSettingsData }) {
  const router = useRouter();
  const action = useAction();
  const profileAction = useAction();
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    await profileAction.run(async () => {
      await request('profile', 'PATCH', { name });
      profileAction.setMessage({ text: 'Profile updated.', error: false });
      router.refresh();
    });
  }
  async function changeEmail(event: FormEvent) {
    event.preventDefault();
    await action.run(async () => {
      await request('email', 'POST', { email });
      setEmail('');
      action.setMessage({ text: 'Check your current email for the approval link.', error: false });
    });
  }
  async function changePassword(event: FormEvent) {
    event.preventDefault();
    await action.run(async () => {
      if (newPassword !== repeat) throw new Error('The new passwords do not match.');
      await request('password', 'POST', { currentPassword, newPassword });
      setCurrentPassword(''); setNewPassword(''); setRepeat('');
      action.setMessage({ text: 'Password updated.', error: false });
    });
  }
  return (
    <>
      <Section title="Profile" icon="user">
        <form className={styles.form} onSubmit={saveProfile}>
          <label>Display name<input className="input" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} autoComplete="name" /></label>
          {name.trim() !== user.name && <button className="btn btn-primary" disabled={profileAction.busy || !name.trim()}>Save name</button>}
          <Feedback message={profileAction.message} />
        </form>
      </Section>
      <Section title="Security" icon="shield">
        <div className={styles.row}><span>{user.email}</span><span className={styles.tag}>{user.emailVerified ? 'Verified' : 'Unverified'}</span></div>
        {!user.emailVerified && <p className={styles.hint}><a href="/verify?next=%2Fapp%2Faccount">Verify your email</a></p>}
        <details className={styles.details}>
          <summary>Change email address</summary>
          <form className={styles.form} onSubmit={changeEmail}>
            <label>New email<input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></label>
            <p className={styles.hint}>We’ll send approval to your current address, then verify the new one.</p>
            {user.googleLinked && <p className={styles.hint}>Your connected Google sign-in will remain available after the change.</p>}
            <button className="btn btn-primary" disabled={action.busy}>Send approval link</button>
          </form>
        </details>
        <div className={styles.row}><span>Google sign-in</span><span className={styles.tag}>{user.googleLinked ? 'Connected' : 'Not connected'}</span></div>
        {user.appleLinked && <div className={styles.row}><span>Apple sign-in</span><span className={styles.tag}>Connected</span></div>}
        {user.hasPassword ? (
          <details className={styles.details}>
            <summary>Change password</summary>
            <form className={styles.form} onSubmit={changePassword}>
              <label>Current password<input className="input" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required /></label>
              <label>New password<input className="input" type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required /></label>
              <label>Confirm new password<input className="input" type="password" autoComplete="new-password" minLength={8} value={repeat} onChange={(e) => setRepeat(e.target.value)} required /></label>
              <button className="btn btn-primary" disabled={action.busy}>Update password</button>
            </form>
          </details>
        ) : <p className={styles.hint}><a href="/reset">Set a password by email</a></p>}
        <Feedback message={action.message} />
      </Section>
    </>
  );
}

export function AccountPreferences({ timeZone, zones: availableZones }: { timeZone: string; zones: string[] }) {
  const router = useRouter();
  const action = useAction();
  const [zone, setZone] = useState(timeZone);
  const [deviceMessage, setDeviceMessage] = useState('');
  const zones = [...availableZones];
  if (!zones.includes(timeZone)) zones.unshift(timeZone);
  function useDeviceZone() {
    try {
      const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (!detected || !zones.includes(detected)) throw new Error();
      setZone(detected);
      setDeviceMessage(detected === timeZone ? 'Your device time zone is already saved.' : 'Device time zone selected. Save to apply it.');
    } catch { setDeviceMessage('Could not detect your device time zone. Choose one above.'); }
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    await action.run(async () => {
      await request('preferences', 'PATCH', { timeZone: zone });
      action.setMessage({ text: 'Preferences saved.', error: false });
      router.refresh();
    });
  }
  return (
    <Section title="Preferences" icon="sliders">
      <form className={styles.form} onSubmit={save}>
        <label>Default event time zone
          <select className="input" value={zone} onChange={(e) => { setZone(e.target.value); setDeviceMessage(''); }}>
            {zones.map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}
          </select>
        </label>
        <p className={styles.hint}>Used when you start a new invitation.</p>
        <button type="button" className="btn btn-ghost" onClick={useDeviceZone}>Use device time zone</button>
        {deviceMessage && <p className={styles.hint} role="status">{deviceMessage}</p>}
        {zone !== timeZone && <button className="btn btn-primary" disabled={action.busy}>Save preference</button>}
        <Feedback message={action.message} />
      </form>
    </Section>
  );
}

export function AccountPrivacy() {
  const action = useAction();
  return (
    <Section title="Privacy & safety" icon="lock">
      <div className={styles.row}><span>Your account data</span><a className="btn btn-ghost" href="/api/account/export">Download data</a></div>
      <BlockedAccounts onlyWhenBlocked />
      <div className={styles.row}><span>Policies and support</span><span><Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link> · <Link href="/support">Support</Link></span></div>
      <details className={styles.details}>
        <summary>Delete account</summary>
        <p className={styles.hint}>We’ll email you a confirmation link. Your account, invitations you own and their photos will be permanently deleted. Payment receipts may be retained.</p>
        <button type="button" className="btn btn-ghost" disabled={action.busy} onClick={() => void action.run(async () => {
          await request('delete', 'POST', {});
          action.setMessage({ text: 'Check your email for the deletion confirmation link.', error: false });
        })}>Send confirmation link</button>
        <Feedback message={action.message} />
      </details>
    </Section>
  );
}
