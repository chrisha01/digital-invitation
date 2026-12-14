import BrandMark from './BrandMark';

export default function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="loading-screen" aria-busy="true" aria-live="polite">
      <div className="brand loading-brand" aria-hidden="true">
        <BrandMark />
      </div>
      <span className="sr-only" role="status">{label}</span>
    </div>
  );
}
