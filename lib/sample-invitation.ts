import { buildInvitation } from './defaults';
import { guestFacing, type GuestPageViewer } from './guest-view';

const invitation = buildInvitation('gilded-arch');
// The demo is intentionally open so visitors can try a practice RSVP.
invitation.settings.visibility = 'link-only';
export const sampleInvitation = guestFacing({ ...invitation, id: 'sample' }, null);
export const sampleViewer: GuestPageViewer = {
  guest: null,
  name: 'Sample Guest',
  token: null,
  passSvg: null,
  linkExpired: false,
};
