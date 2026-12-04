export default function MomentsButtonContent({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <>
      <span className="moments-action-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="21" height="21" fill="none">
          <path d="M4 8.2h3l1.5-2h7l1.5 2h3A1.8 1.8 0 0 1 22 10v8a1.8 1.8 0 0 1-2 1.8H4A1.8 1.8 0 0 1 2 18v-8a1.8 1.8 0 0 1 2-1.8Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
          <circle cx="12" cy="13.5" r="3.5" stroke="currentColor" strokeWidth="1.6" />
          <circle className="moments-action-flash" cx="18.2" cy="10.6" r=".9" fill="currentColor" />
        </svg>
      </span>
      <span className="moments-action-copy">
        <strong>{title}</strong>
        <small>{subtitle}</small>
      </span>
      <span className="moments-action-plan">Suite</span>
      <svg className="moments-action-arrow" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
        <path d="M7 17 17 7M8 7h9v9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </>
  );
}
