'use client';

import { useEffect, useRef, useState } from 'react';
import GatherlyIcon from '@/components/GatherlyIcon';
import styles from './Notifications.module.css';
import { currentUnreadCount } from './notification-events';
import { NOTIFICATION_POPOVER_STATE, openNotificationPopover, type NotificationPopoverRequest } from './notification-popover-events';

export function refreshNotificationCount() {
  window.dispatchEvent(new Event('gatherly-notifications-changed'));
}

export default function NotificationLink({ menu = false }: { menu?: boolean }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [count, setCount] = useState(0);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    const update = () => setCount(currentUnreadCount());
    update();
    window.addEventListener('gatherly-notifications-updated', update);
    const onState = (event: Event) => setExpanded((event as CustomEvent<NotificationPopoverRequest | null>).detail?.anchor === trigger.current);
    window.addEventListener(NOTIFICATION_POPOVER_STATE, onState);
    return () => {
      window.removeEventListener('gatherly-notifications-updated', update);
      window.removeEventListener(NOTIFICATION_POPOVER_STATE, onState);
    };
  }, []);
  const badge = count > 0 ? <span className={styles.badge} aria-label={`${count} unread notifications`}>{count > 99 ? '99+' : count}</span> : null;
  function open() {
    if (trigger.current) openNotificationPopover(trigger.current);
  }
  if (menu) return <button ref={trigger} type="button" className={`m-more-item ${styles.menuTrigger}`} onClick={open}
    aria-haspopup="dialog" aria-expanded={expanded}>
    <span className="m-more-label">Notifications {badge}</span>
    <span className="m-more-icon" aria-hidden="true"><GatherlyIcon name="bell" size={24} /></span>
  </button>;
  return <button ref={trigger} type="button" className={`m-tab ${styles.tabTrigger}${expanded ? ' is-active' : ''}`}
    onClick={open} aria-haspopup="dialog" aria-expanded={expanded}>
    <GatherlyIcon name="bell" size={22} /><span>Notifications</span>{badge}
  </button>;
}
