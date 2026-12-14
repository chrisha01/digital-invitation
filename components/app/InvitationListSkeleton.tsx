import styles from './InvitationListSkeleton.module.css';

/** Holds the invitation list's shape while its rows are being loaded. */
export default function InvitationListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className={styles.loading} aria-busy="true">
      <span className="sr-only" role="status">Loading your invitations</span>
      <section className="m-panel" aria-hidden="true">
        <span className={styles.heading} />
        <ul className="m-list">
          {Array.from({ length: count }, (_, index) => (
            <li className={`m-card ${styles.card}`} key={index}>
              <span className={`m-card-thumb ${styles.thumb}`} />
              <span className={styles.content}>
                <span className={`${styles.line} ${styles.title}`} />
                <span className={`${styles.line} ${styles.date}`} />
                <span className={`${styles.line} ${styles.location}`} />
                <span className={`${styles.line} ${styles.counts}`} />
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
