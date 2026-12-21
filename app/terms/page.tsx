import type { Metadata } from 'next';
import InformationPage from '@/components/InformationPage';

export const metadata: Metadata = { title: 'Terms of use' };

export default function TermsPage() {
  return <InformationPage title="Terms of use" intro="Guidelines for using Gatherly invitations and event tools.">
    <section><h2>Using Gatherly</h2><p>Use Gatherly lawfully and respect the privacy and rights of guests, hosts and other users. Keep your account credentials and private invitation links secure.</p></section>
    <section><h2>Content standards</h2><p>Only upload or publish content you have permission to use. Abusive, hateful, threatening, harassing, sexually explicit, exploitative, deceptive, spam and unlawful content are prohibited. Do not disclose another person’s private information without permission.</p>
      <p>Child sexual abuse and exploitation are strictly prohibited, including grooming, sexual imagery involving minors and any facilitation of child exploitation. Do not upload or distribute child sexual abuse material.</p></section>
    <section><h2>Events and payments</h2><p>Hosts are responsible for their event details and for deciding who can access their invitations. Paid plans provide the features and limits shown at purchase. Contact support if you have a billing question.</p></section>
    <section><h2>Safety and support</h2><p>Report inappropriate content using the reporting controls or contact <a href="mailto:hello@withgatherly.com">hello@withgatherly.com</a>. Gatherly may remove content or restrict accounts that violate these standards. For child safety concerns, contact <a href="mailto:hello@withgatherly.com?subject=Child%20safety%20concern">hello@withgatherly.com</a>.</p></section>
  </InformationPage>;
}
