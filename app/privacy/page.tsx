import type { Metadata } from 'next';
import InformationPage from '@/components/InformationPage';

export const metadata: Metadata = { title: 'Privacy policy' };

export default function PrivacyPage() {
  return <InformationPage title="Privacy policy" intro="How Gatherly handles information when you create or attend an event.">
    <section><h2>Information we use</h2>
      <p>Account information can include your name, email, sign-in information and preferences. Invitations may include event details, guest names and contact information, RSVPs, messages, photos and artwork you choose to upload.</p>
      <p>When you use a shared camera, comments or an Event Page, the information you submit is used to provide those features. We also record acceptance of our content standards. Payment providers process payment details and share transaction status with Gatherly. For Google Play purchases, we use purchase identifiers and verification information to activate your plan and prevent duplicate fulfillment.</p>
      <p>When you report or block content, we store the target and your choice. Reports may include your reason and any details you submit so our team can review safety concerns.</p>
    </section>
    <section><h2>How information is shared</h2>
      <p>Hosts and authorized co-hosts can access guest information needed to manage their events. Public Event Pages can be viewed by anyone. Private content is available according to the event’s access settings.</p>
      <p>Service providers may process information for hosting, storage, email delivery, sign-in and payments. Check visibility settings before publishing or sharing a link.</p>
      <p>If you sign in with Apple, Gatherly receives your Apple sign-in identifier and, when provided, your name and email or private relay address. We securely retain an encrypted Apple authorization token to revoke access when you delete your account.</p>
      <p>If you choose Draft with AI, Gatherly sends your event brief and time zone to Google Gemini to generate editable suggestions. Avoid including names, private addresses or sensitive information. You can create an invitation without AI.</p>
    </section>
    <section><h2>Your choices and data</h2>
      <p>You can manage account preferences, blocked accounts and deletion in Account settings, or <a href="/account/delete">request account deletion on the web</a>. Deleting your account permanently removes invitations you own and their photos. Hosts can manage invitation and guest information. Guests can contact the host about information they submitted to an event.</p>
      <p>Information is retained as needed to provide the service, address security issues and meet applicable legal obligations. Some transaction records may need to be retained after account deletion.</p>
    </section>
    <section><h2>Contact</h2><p>For privacy questions or data requests, email <a href="mailto:hello@withgatherly.com">hello@withgatherly.com</a>.</p></section>
  </InformationPage>;
}
