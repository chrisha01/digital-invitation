export type HostNotice = {
  id: string;
  invitationId: string;
  invitationTitle: string;
  guestName: string;
  status: 'yes' | 'no' | 'maybe';
  createdAt: string;
  readAt: string | null;
};

let unreadCount = 0;
export const currentUnreadCount = () => unreadCount;
export function publishUnreadCount(count: number) {
  unreadCount = count;
  window.dispatchEvent(new Event('gatherly-notifications-updated'));
}
