import { cache } from 'react';
import { getInvitation } from './store';

/**
 * One document read per request.
 *
 * A guest page needs the same invitation twice — once for its link preview and
 * once to render the card — and before this each half queued its own query.
 * React's cache is scoped to the request, so the two callers share one read and
 * a later visitor is never handed a stale document.
 */
export const invitationForRequest = cache(getInvitation);
