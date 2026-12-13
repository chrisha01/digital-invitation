'use client';

import type { Invitation } from '@/lib/types';

type Visibility = NonNullable<Invitation['settings']['visibility']>;

export default function EventVisibilityToggle({
  value,
  onChange,
  disabled = false,
  publicListingPending = false,
  idPrefix = 'event-visibility',
}: {
  value: Visibility;
  onChange: (value: Visibility) => void;
  disabled?: boolean;
  publicListingPending?: boolean;
  idPrefix?: string;
}) {
  const isPublic = value === 'public';
  const helpId = `${idPrefix}-help`;

  return (
    <div className="event-visibility-control">
      <label className="event-visibility-toggle" htmlFor={idPrefix}>
        <span className="event-visibility-toggle-label">Make this event public</span>
        <input
          id={idPrefix}
          type="checkbox"
          role="switch"
          checked={isPublic}
          disabled={disabled}
          aria-label="Make this event public"
          aria-describedby={helpId}
          onChange={(event) => onChange(event.currentTarget.checked ? 'public' : 'private')}
        />
        <span className="event-visibility-track" aria-hidden="true" />
      </label>
      <p className="event-visibility-help" id={helpId}>
        {value === 'public'
          ? publicListingPending
            ? 'Public: this event appears in Discover after you claim the draft with an account. Until then, share its invitation link. Add a public area for city filters; Nearby also needs an approximate location.'
            : 'Public: anyone can find this event in Discover. Add a public area for city filters; nearby search also needs an approximate venue location.'
          : value === 'link-only'
            ? 'This existing event is unlisted, but its current invitation URL still works. Turn Public on to list it; turning it off afterward saves as Private and requires signed personal guest links.'
            : 'Private: only invited guests with their signed personal links can view this event. The general invitation link will not show its details.'}
      </p>
    </div>
  );
}
