import { useUIStore } from '../../../store/uiStore';
import type { ToastType } from '../../../store/uiStore';
import styles from './Toast.module.css';

const TYPE_CLASS: Record<ToastType, string> = {
  info: '',
  success: styles.success,
  warning: styles.warning,
  danger: styles.danger,
};

export function Toast() {
  const toastQueue = useUIStore((s) => s.toastQueue);

  if (toastQueue.length === 0) return null;

  return (
    // Stapel als Flex-Spalte statt fester bottom-Abstände pro Index: mehrzeilige
    // Meldungen überlappten sich, und unten mittig deckten sie den Spieltipp zu.
    <div className={styles.container} role="status" aria-live="polite">
      {toastQueue.map((toast) => (
        <div
          key={toast.id}
          className={`${styles.root} ${TYPE_CLASS[toast.type] ?? ''} ${toast.major ? styles.major : ''}`}
        >
          {toast.msg}
        </div>
      ))}
    </div>
  );
}
