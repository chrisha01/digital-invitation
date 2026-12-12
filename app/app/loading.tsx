import type { CSSProperties } from 'react';
import styles from '@/components/app/AppLoadingSkeleton.module.css';

export default function AppLoading() {
  return (
    <main className={styles.page} aria-busy="true">
      <p className={styles.srOnly} role="status">Loading your workspace…</p>
      <div className={styles.header} aria-hidden="true">
        <div className={styles.heading}>
          <span className={`${styles.block} ${styles.eyebrow}`} />
          <span className={`${styles.block} ${styles.title}`} />
          <span className={`${styles.block} ${styles.subtitle}`} />
        </div>
        <span className={`${styles.block} ${styles.action}`} />
      </div>

      <div className={styles.filters} aria-hidden="true">
        <span className={`${styles.block} ${styles.filter}`} />
        <span className={`${styles.block} ${styles.filterShort}`} />
      </div>

      <div className={styles.cards} aria-hidden="true">
        {[0, 1, 2].map((item) => (
          <article className={styles.card} key={item} style={{ '--delay': `${item * 70}ms` } as CSSProperties}>
            <div className={`${styles.block} ${styles.art}`} />
            <div className={styles.cardBody}>
              <span className={`${styles.block} ${styles.cardTitle}`} />
              <span className={`${styles.block} ${styles.cardMeta}`} />
              <span className={`${styles.block} ${styles.cardMetaShort}`} />
              <div className={styles.cardFooter}>
                <span className={`${styles.block} ${styles.badge}`} />
                <span className={`${styles.block} ${styles.cardLink}`} />
              </div>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
