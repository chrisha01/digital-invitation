import { EVENT_PAGE_SECTIONS, type EventPageConfig, type EventPageSection } from './event-page';

/** A section must be enabled and explicitly available to the general public. */
export function isPublicEventPageSection(config: EventPageConfig, section: EventPageSection): boolean {
  return !config.hiddenSections?.includes(section) && config.sectionAudience?.[section] !== 'invited' &&
    (section !== 'updates' || config.showUpdates);
}

/** Produce a safe snapshot before sending a public page or preview to a browser. */
function projectEventPageConfig(config: EventPageConfig, visible: (section: EventPageSection) => boolean): EventPageConfig {
  const result: EventPageConfig = {
    ...config,
    schedule: visible('schedule') ? config.schedule : [],
    locationNotes: visible('location') ? config.locationNotes : '',
    faqs: visible('faqs') ? config.faqs : [],
    showUpdates: visible('updates'),
    hiddenSections: EVENT_PAGE_SECTIONS.filter(section => !visible(section)),
  };
  delete result.sectionAudience;
  if (!visible('location')) {
    delete result.publicArea;
    delete result.publicLocation;
  }
  // Legacy dress/travel values can live under details. Resolve them before
  // removing details so a restricted field cannot leak through another section.
  if (visible('dressCode')) {
    result.dressCode = config.dressCode ?? {
      text: visible('details') ? config.details?.dressCode ?? '' : '', colors: [],
    };
  } else delete result.dressCode;
  if (visible('travel')) {
    result.travel = config.travel ?? {
      text: visible('details') ? config.details?.travel ?? '' : '', links: [],
    };
  } else delete result.travel;
  if (visible('details') && config.details) {
    result.details = { ...config.details, dressCode: '', travel: '' };
  } else delete result.details;
  if (!visible('sessions')) delete result.sessions;
  if (!visible('venue')) delete result.venue;
  if (!visible('links')) delete result.links;
  if (!visible('registry')) delete result.registry;
  if (!visible('gallery')) delete result.gallery;
  if (!visible('recap')) delete result.recap;
  return result;
}

export function publicEventPageConfig(config: EventPageConfig): EventPageConfig {
  return projectEventPageConfig(config, section => isPublicEventPageSection(config, section));
}

/** Published views never receive disabled sections, even for invited viewers. */
export function invitedEventPageConfig(config: EventPageConfig): EventPageConfig {
  return projectEventPageConfig(config, section => !config.hiddenSections?.includes(section) &&
    (section !== 'updates' || config.showUpdates));
}
