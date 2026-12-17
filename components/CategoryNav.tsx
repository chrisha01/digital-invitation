'use client';

import Link from 'next/link';

const FEATURED_CATEGORIES = new Set([
  'Birthday',
  'Wedding',
  'Party',
  'Baby',
  'Holiday',
  'Spring',
]);

/** Keep common starting points visible and tuck the longer tail behind one row. */
export default function CategoryNav({
  categories,
  active,
}: {
  categories: string[];
  active: string | null;
}) {
  const featured = categories.filter((name) => FEATURED_CATEGORIES.has(name));
  const additional = categories.filter((name) => !FEATURED_CATEGORIES.has(name));
  const activeIsAdditional = active !== null && !FEATURED_CATEGORIES.has(active);

  return (
    <nav className="cat-nav" aria-label="Design categories">
      <Link
        className={active ? 'cat-chip' : 'cat-chip is-on'}
        aria-current={active === null ? 'page' : undefined}
        href="/#designs"
        scroll={false}
      >
        All
      </Link>
      {featured.map((name) => (
        <Link
          key={name}
          className={active === name ? 'cat-chip is-on' : 'cat-chip'}
          aria-current={active === name ? 'page' : undefined}
          href={`/?category=${encodeURIComponent(name)}#designs`}
          scroll={false}
        >
          {name}
        </Link>
      ))}
      {additional.length ? (
        <details className="cat-more" open={activeIsAdditional}>
          <summary className="cat-chip cat-more-trigger">More categories</summary>
          <div className="cat-more-menu">
            {additional.map((name) => (
              <Link
                key={name}
                className={active === name ? 'cat-chip is-on' : 'cat-chip'}
                aria-current={active === name ? 'page' : undefined}
                href={`/?category=${encodeURIComponent(name)}#designs`}
                scroll={false}
              >
                {name}
              </Link>
            ))}
          </div>
        </details>
      ) : null}
      <details className="cat-mobile">
        <summary>
          <span>Browse by occasion</span>
          <strong>{active ?? 'All occasions'}</strong>
        </summary>
        <div className="cat-mobile-options">
          {[null, ...categories].map((name) => (
            <Link
              key={name ?? 'all'}
              className={active === name ? 'cat-chip is-on' : 'cat-chip'}
              aria-current={active === name ? 'page' : undefined}
              href={name ? `/?category=${encodeURIComponent(name)}#designs` : '/#designs'}
              scroll={false}
              onClick={(event) => {
                const details = event.currentTarget.closest('details');
                if (details) details.open = false;
              }}
            >
              {name ?? 'All occasions'}
            </Link>
          ))}
        </div>
      </details>
    </nav>
  );
}
