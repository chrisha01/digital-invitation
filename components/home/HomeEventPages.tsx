import GatherlyIcon from '@/components/GatherlyIcon';
import Link from 'next/link';
import EventGardenArtwork from '@/components/EventGardenArtwork';
import styles from './HomeEventPages.module.css';

/** A compact illustration of the published Event Page, using its cover artwork. */
export default function HomeEventPages() {
  return <article className={styles.card} id="event-pages" tabIndex={-1} aria-labelledby="event-pages-title">
    <div className={styles.art} aria-hidden="true">
      <div className={styles.page}>
        <div className={styles.bar}><span><i>g</i> Gatherly</span><small>Event page</small></div>
        <div className={styles.cover}><EventGardenArtwork /></div>
        <div className={styles.body}>
          <span className={styles.kicker}>Hosted by Amelia &amp; Jonah</span>
          <strong>Garden reception</strong>
          <span className={styles.date}>Saturday, September 12 · The Garden House</span>
          <div className={styles.rule} />
          <span className={styles.kicker}>The schedule</span>
          <div className={styles.row}><span>4:00 PM</span><b>Welcome drinks</b></div>
          <div className={styles.row}><span>5:30 PM</span><b>Dinner</b></div>
        </div>
      </div>
    </div>
    <div className={styles.copy}>
      <h3 id="event-pages-title">Event Pages</h3>
      <p>Give guests one place for schedules, venue details, gift lists and updates. Choose whether the page is public or private.</p>
      <Link className={`btn btn-ghost ${styles.link}`} href="/app">Open workspace <GatherlyIcon name="forward" size={16} /></Link>
      <p className={styles.note}>Included with Letter and Suite. Find the editor under Manage event.</p>
    </div>
  </article>;
}
