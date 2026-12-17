'use client';

import { IconLabel } from '@/components/GatherlyIcon';

import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import { EVENT_PAGE_BACKGROUNDS, type EventPageBackground } from '@/lib/event-page';
import { eventPageThemeStyle } from '@/lib/event-page-themes';
import styles from './NearbyEvents.module.css';

type PublicEvent = {
  id: string;
  title: string;
  host: string;
  startsAt: string;
  area: string;
  background: string;
  distanceKm?: number;
};

type SearchMode = 'all' | 'city' | 'nearby';
type PublicEventPage = { events: PublicEvent[]; hasMore: boolean };

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date to be announced'
    : date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

async function requestPublicEvents(city?: string, offset = 0): Promise<PublicEventPage> {
  const params = new URLSearchParams();
  if (city) params.set('city', city);
  if (offset) params.set('offset', String(offset));
  const serialized = params.toString();
  const query = serialized ? `?${serialized}` : '';
  const response = await fetch(`/api/discover/events${query}`, { cache: 'no-store' });
  const body = (await response.json().catch(() => null)) as
    | { events?: PublicEvent[]; hasMore?: boolean; error?: string }
    | null;
  if (!response.ok) throw new Error(body?.error ?? 'Could not load public events.');
  return { events: body?.events ?? [], hasMore: body?.hasMore ?? false };
}

export default function NearbyEvents() {
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<SearchMode>('all');
  const [error, setError] = useState('');
  const [city, setCity] = useState('');
  const [activeCity, setActiveCity] = useState('');
  const [radiusKm, setRadiusKm] = useState(30);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [nearbyOptionsOpen, setNearbyOptionsOpen] = useState(false);
  const [nearbyStage, setNearbyStage] = useState<'location' | 'events' | null>(null);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let active = true;
    requestPublicEvents()
      .then((page) => {
        if (!active) return;
        setEvents(page.events);
        setHasMore(page.hasMore);
        setOffset(page.events.length);
        setMode('all');
      })
      .catch((problem: unknown) => {
        if (active) setError(problem instanceof Error ? problem.message : 'Could not load public events.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  async function showAll() {
    setLoading(true);
    setError('');
    try {
      const page = await requestPublicEvents();
      setEvents(page.events);
      setHasMore(page.hasMore);
      setOffset(page.events.length);
      setMode('all');
      setActiveCity('');
      setCity('');
      setNearbyOptionsOpen(false);
      setFiltersOpen(false);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not load public events.');
    } finally {
      setLoading(false);
    }
  }

  async function searchCity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = city.trim();
    if (!value) {
      setError('Enter a city or area to search.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const page = await requestPublicEvents(value);
      setEvents(page.events);
      setHasMore(page.hasMore);
      setOffset(page.events.length);
      setMode('city');
      setActiveCity(value);
      setNearbyOptionsOpen(false);
      setFiltersOpen(false);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not search this city.');
    } finally {
      setLoading(false);
    }
  }

  async function findNearby() {
    if (!navigator.geolocation) {
      setError('Location search is not available in this browser.');
      return;
    }

    setNearbyStage('location');
    setLoading(true);
    setError('');
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          maximumAge: 60_000,
          timeout: 12_000,
        });
      });
      setNearbyStage('events');
      const response = await fetch('/api/discover/nearby', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          radiusKm,
        }),
      });
      const body = (await response.json().catch(() => null)) as
        | { events?: PublicEvent[]; error?: string }
        | null;
      if (!response.ok) throw new Error(body?.error ?? 'Could not find nearby events.');
      setEvents(body?.events ?? []);
      setHasMore(false);
      setOffset(0);
      setMode('nearby');
      setActiveCity('');
      setFiltersOpen(false);
      setNearbyOptionsOpen(false);
    } catch (problem) {
      const locationError = problem as GeolocationPositionError | null;
      setError(locationError && typeof locationError.code === 'number'
        ? locationError.code === 1
          ? 'Allow location access in your browser to find events nearby.'
          : 'We could not determine your location. You can try again.'
        : problem instanceof Error ? problem.message : 'Could not find nearby events.');
    } finally {
      setLoading(false);
      setNearbyStage(null);
    }
  }

  async function loadMore() {
    if (loading || loadingMore || !hasMore || mode === 'nearby') return;
    setLoadingMore(true);
    setError('');
    try {
      const page = await requestPublicEvents(mode === 'city' ? activeCity : undefined, offset);
      setEvents((current) => [...current, ...page.events]);
      setOffset((current) => current + page.events.length);
      setHasMore(page.hasMore);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not load more public events.');
    } finally {
      setLoadingMore(false);
    }
  }

  const heading = mode === 'nearby'
    ? 'Events near you'
    : mode === 'city'
      ? `Events in ${activeCity}`
      : 'All public events';

  return (
    <section className="nearby-events" aria-labelledby="nearby-events-title" aria-busy={loading}>
      <div className="nearby-events-heading">
        <div>
          <h1 id="nearby-events-title">{heading}</h1>
        </div>
        <div className={`nearby-events-controls ${styles.controls}`}>
          {mode !== 'all' ? (
            <button className="btn btn-ghost" type="button" onClick={() => void showAll()} disabled={loading}>
              All public events
            </button>
          ) : null}
          <button
            className={`btn btn-ghost ${styles.mobileFilterToggle}`}
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="discover-location-filters"
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <IconLabel name="sliders">{filtersOpen ? 'Hide location filters' : 'Filter by city or nearby'}</IconLabel>
          </button>
          <div
            className={`${styles.locationFilters}${filtersOpen ? ` ${styles.locationFiltersOpen}` : ''}`}
            id="discover-location-filters"
          >
            <form className="discover-city-filter" onSubmit={(event) => void searchCity(event)}>
              <label className="sr-only" htmlFor="discover-city">Filter by city or area</label>
              <input
                id="discover-city"
                className="input"
                type="search"
                maxLength={100}
                placeholder="Search a city or area"
                value={city}
                onChange={(event) => setCity(event.target.value)}
              />
              <button className="btn btn-ghost" type="submit" disabled={loading}>
                Search city
              </button>
            </form>
            <div className={styles.nearbyFilter}>
              <button
                className="btn btn-ghost nearby-events-nearby-toggle"
                type="button"
                aria-expanded={nearbyOptionsOpen}
                aria-controls="discover-nearby-options"
                onClick={() => setNearbyOptionsOpen((open) => !open)}
              >
                {nearbyOptionsOpen ? 'Close nearby search' : 'Find nearby events'}
              </button>
              {nearbyOptionsOpen ? (
                <div className="nearby-events-options" id="discover-nearby-options">
                  <label className="nearby-events-radius">
                    Within
                    <select className="input" value={radiusKm} onChange={(event) => setRadiusKm(Number(event.target.value))}>
                      <option value={5}>5 km</option>
                      <option value={10}>10 km</option>
                      <option value={30}>30 km</option>
                    </select>
                  </label>
                  <button className="btn btn-primary" type="button" onClick={() => void findNearby()} disabled={loading}>
                    <IconLabel name="pin">{nearbyStage === 'location' ? 'Getting your location…' : nearbyStage === 'events' ? 'Finding events…' : 'Use my location'}</IconLabel>
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
      <p className="nearby-events-privacy">Your location is used only when you choose Nearby and is not saved to your account.</p>
      {error ? <p className="nearby-events-message" role="alert">{error}</p> : null}
      {loading ? (
        <>
          <p className={`nearby-events-message ${styles.loadingStatus}`} role="status">Loading public events…</p>
          <div className={`nearby-events-grid ${styles.skeletonGrid}`} aria-hidden="true">
            {Array.from({ length: 6 }, (_, index) => (
              <div className={styles.skeletonCard} key={index}>
                <div className={styles.skeletonArtwork}>
                  <span className={styles.skeletonTitle} />
                </div>
                <span className={styles.skeletonMeta} />
                <span className={styles.skeletonArea} />
              </div>
            ))}
          </div>
        </>
      ) : null}
      {!loading && !error && !events.length ? (
        <div className={`nearby-events-message ${styles.emptyState}`} role="status">
          <p>{mode === 'nearby'
            ? `No public events found within ${radiusKm} km yet.`
            : mode === 'city'
              ? `No public events found in ${activeCity} yet.`
              : 'No public events yet.'}</p>
          {mode === 'all' ? (
            <a className="btn btn-primary" href="/create">Create an event</a>
          ) : (
            <button className="btn btn-ghost" type="button" onClick={() => void showAll()} disabled={loading}>
              View all public events
            </button>
          )}
        </div>
      ) : null}
      {!loading && !error && events.length ? (
        <>
          <p className="nearby-events-message" role="status">
            {hasMore ? 'Showing ' : ''}{events.length} public {events.length === 1 ? 'event' : 'events'}
          </p>
          <div className="nearby-events-grid">
            {events.map((event) => {
              const background = EVENT_PAGE_BACKGROUNDS.includes(event.background as EventPageBackground)
                ? event.background as EventPageBackground : 'default';
              const theme = eventPageThemeStyle(background) as Record<string, string>;
              const eventStyle = {
                '--event-design-bg': theme['--event-page-background'] ?? '#fbf7ef',
                '--event-design-pattern': theme['--event-page-pattern'] ?? 'none',
                '--event-design-ink': theme['--ink'] ?? '#2c2620',
                '--event-design-accent': theme['--event-accent'] ?? '#a17b45',
                '--event-design-border': theme['--line'] ?? '#d5c6ad',
                '--event-design-heading': 'Georgia',
              } as CSSProperties;
              return (
                <a
                  className={`nearby-event-card ${styles.resultCard}`}
                  href={`/event-page/${encodeURIComponent(event.id)}`}
                  key={event.id}
                  style={eventStyle}
                >
                  <div className={styles.eventArtwork}>
                    <h3 className={styles.artTitle}>{event.title}</h3>
                    <span className={styles.artRule} />
                  </div>
                  <div className={styles.eventDetails}>
                    <p>{formatDate(event.startsAt)}{event.host ? ` · Hosted by ${event.host}` : ''}</p>
                    <div className={styles.eventFooter}>
                      {event.area ? <span className={styles.eventArea}>{event.area}</span> : <span />}
                      {typeof event.distanceKm === 'number' ? (
                        <span className="nearby-event-distance">{Math.round(event.distanceKm)} km away</span>
                      ) : null}
                    </div>
                  </div>
                </a>
              );
            })}
          </div>
          {hasMore ? (
            <div className="nearby-events-more">
              <button className="btn btn-ghost" type="button" onClick={() => void loadMore()} disabled={loadingMore}>
                {loadingMore ? 'Loading more…' : 'Show more events'}
              </button>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
