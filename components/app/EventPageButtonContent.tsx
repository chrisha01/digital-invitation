export default function EventPageButtonContent({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <>
      <span className="suite-action-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="21" height="21" fill="none">
          <rect x="3" y="4" width="18" height="16" rx="2" stroke="currentColor" strokeWidth="1.6" />
          <path d="M3 9h18M7 13h5m-5 3h9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="6.5" cy="6.5" r=".75" fill="currentColor" />
        </svg>
      </span>
      <span className="suite-action-copy">
        <strong>{title}</strong>
        <small>{subtitle}</small>
      </span>
      <span className="suite-action-plan">Suite</span>
      <svg className="suite-action-arrow" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
        <path d="M7 17 17 7M8 7h9v9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </>
  );
}
