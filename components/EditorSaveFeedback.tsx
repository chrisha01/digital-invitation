import type { EditorSaveStatus } from '@/lib/editor-save';
import styles from './EditorSaveFeedback.module.css';

const labels: Record<EditorSaveStatus, string> = {
  saved: 'Saved',
  pending: 'Unsaved changes',
  saving: 'Saving…',
  failed: 'Couldn’t save',
};

export default function EditorSaveFeedback({ status, retry, className }: {
  status: EditorSaveStatus;
  retry: () => Promise<boolean>;
  className: string;
}) {
  return (
    <div className={styles.feedback}>
      <span role="status" className={`${className} is-${status}`}>{labels[status]}</span>
      {status === 'failed' ? (
        <button type="button" className={styles.retry} onClick={() => void retry()}>
          Retry
        </button>
      ) : null}
    </div>
  );
}
