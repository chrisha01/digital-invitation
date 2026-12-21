import type { Metadata } from 'next';
import InformationPage from '@/components/InformationPage';

export const metadata: Metadata = { title: 'Support' };

export default function SupportPage() {
  return <InformationPage title="Support" intro="Get help with your Gatherly account or event.">
    <section><h2>Contact us</h2><p>Email <a href="mailto:hello@withgatherly.com">hello@withgatherly.com</a> for account, billing or privacy help. Include a description of the issue and avoid sending passwords or private guest links.</p></section>
    <section><h2>Report a safety concern</h2><p>Use the report control on an event, comment or photo when available. You can also email support with the content link and a description of the concern.</p></section>
    <section><h2>Account settings</h2><p>Sign in to manage your profile and preferences, or <a href="/account/delete">request account deletion</a> without the app.</p></section>
  </InformationPage>;
}
