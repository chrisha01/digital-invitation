export type NotificationPopoverRequest = { anchor: HTMLElement };
export const OPEN_NOTIFICATIONS = 'gatherly-open-notification-popover';
export const NOTIFICATION_POPOVER_STATE = 'gatherly-notification-popover-state';

export function openNotificationPopover(anchor: HTMLElement) {
  window.dispatchEvent(new CustomEvent<NotificationPopoverRequest>(OPEN_NOTIFICATIONS, { detail: { anchor } }));
}
