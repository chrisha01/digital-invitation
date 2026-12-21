import Link from 'next/link';
import type { ReactNode } from 'react';
import BrandMark from './BrandMark';
import styles from './InformationPage.module.css';

export default function InformationPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return <div className={styles.shell}>
    <header className={styles.header}><Link href="/" className="brand" aria-label="Gatherly home"><BrandMark /></Link></header>
    <main className={styles.main}>
      <p className={styles.eyebrow}>Gatherly information</p>
      <h1>{title}</h1><p className={styles.intro}>{intro}</p>
      <div className={styles.content}>{children}</div>
    </main>
    <nav className={styles.links} aria-label="Gatherly information">
      <Link href="/privacy">Privacy policy</Link><Link href="/terms">Terms of use</Link><Link href="/support">Support</Link>
    </nav>
  </div>;
}
