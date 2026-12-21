/** Store marks are decorative while the apps are awaiting release. */
export default function HomeMobileApps() {
  return <section className="home-mobile-apps" aria-labelledby="mobile-apps-title">
    <div className="home-mobile-apps-copy">
      <p className="home-mobile-apps-eyebrow">Gatherly on mobile</p>
      <h2 id="mobile-apps-title">Gatherly for iOS and Android</h2>
      <p>The mobile apps are coming soon. In the meantime, create invitations and track RSVPs in your browser.</p>
    </div>
    <ul className="home-mobile-apps-stores" aria-label="Mobile app availability">
      <li>
        <span className="home-store-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor">
            <path d="M18.71 12.54c.03 3.17 2.78 4.22 2.81 4.23-.02.07-.44 1.51-1.46 2.99-.88 1.28-1.8 2.55-3.24 2.58-1.42.03-1.88-.84-3.5-.84-1.61 0-2.12.81-3.46.87-1.39.05-2.45-1.39-3.34-2.66-1.8-2.6-3.18-7.34-1.33-10.56.91-1.6 2.55-2.62 4.32-2.65 1.35-.03 2.62.91 3.45.91.82 0 2.36-1.13 3.98-.96.68.03 2.59.28 3.81 2.07-.1.06-2.27 1.33-2.24 3.95zM15.4 4.79c.74-.9 1.24-2.15 1.1-3.39-1.06.04-2.35.71-3.12 1.61-.69.8-1.29 2.07-1.13 3.28 1.18.09 2.4-.6 3.15-1.5z" />
          </svg>
        </span>
        <span className="home-store-copy"><strong>App Store</strong><small>iOS · Coming soon</small></span>
      </li>
      <li>
        <span className="home-store-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="26" height="26">
            <path fill="#4285F4" d="M3.5 2.5 14 12 3.5 21.5c-.5-.5-.8-1.2-.8-2V4.5c0-.8.3-1.5.8-2Z" />
            <path fill="#34A853" d="m3.5 2.5 12.8 7.2L14 12 3.5 2.5Z" />
            <path fill="#FBBC04" d="m16.3 9.7 4.1 2.3-4.1 2.3L14 12l2.3-2.3Z" />
            <path fill="#EA4335" d="m14 12 2.3 2.3-12.8 7.2L14 12Z" />
          </svg>
        </span>
        <span className="home-store-copy"><strong>Google Play</strong><small>Android · Coming soon</small></span>
      </li>
    </ul>
  </section>;
}
