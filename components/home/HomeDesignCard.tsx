import Link from 'next/link';
import type { ReactNode } from 'react';

/** The gallery card opens the selected design in the invitation creator. */
export default function HomeDesignCard({ href, name, children }: {
  href: string; name: string; children: ReactNode;
}) {
  return <article className="home-design-item">
    <Link className="gallery-item" href={href} aria-label={`Start with ${name}`}>{children}</Link>
  </article>;
}
