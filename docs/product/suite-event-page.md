# Suite Plan: Event Page

**Status:** The Suite Event Page editor and published guest page are available.
Discussion access is configured in the Event Page editor. Manage contains
message and participant moderation.

### Guest discussion first release

- Owners enable discussion and explicitly select guests who may participate.
  Access requires a current signed personal invitation link and a current grant.
- Hosts and selected guests can post and reply. Guests can also ask the host
  team privately. Hosts can pin, hide and restore messages or block participants.
- Guests can react, remove their own messages and opt in to in-app updates.
  Direct replies appear as unread in the discussion. The page refreshes while
  open; email and push notifications are outside this release.
- The editor supports covers, grouped background themes, three layouts, introduction, schedule, location
  notes, guest information, useful links, FAQs, host updates and discussion
  access. Sections can be reordered and hidden.
- Background palettes apply to the guest page and its preview, including
  coordinated text, surfaces, accents and subtle patterns.
- Background collections include classic palettes, four seasons, ten holidays
  and seven celebrations. Each occasion theme has its own line illustration.
- Published pages can be shared from the editor. Private Event Pages use personal
  Event Page links in the guest list.
- Optional sections include gift registries with uploaded thumbnails, dress
  code palettes, travel links and a host-curated photo gallery. Empty sections
  remain hidden. Guest questions use the verified-guest discussion controls.
- Hosts can enable invitation requests on public Event Pages and review them
  before adding a guest. Personal invitation links are shared separately.
- If Suite ends, the saved editor becomes read-only. Guest access to the
  published Event Page resumes when Suite is restored.

## Design study

The interactive [guest and host design study](suite-event-page-design.html)
shows a fictional garden event. Switch between Guest page and Host editor to
explore the proposed layout. The prototype keeps changes in memory only and
does not publish, send RSVPs, or connect to Gatherly accounts.

### Guest page

- Start with a compact cover, host name, event title, date, location and one
  prominent RSVP action. Keep the invitation link available for returning to
  the card.
- Present the schedule as a timeline, location with directions and access
  notes, expandable FAQs, and dated host updates. Hide empty sections.
- On wide screens, use a small section navigation alongside the content. On
  phones, use one column with the RSVP near the top.
- Private Event Pages require signed guest access or host access. Public Event
  Pages appear in Discover when published by a Suite host. Invitation cards
  and envelopes remain private and use signed personal links.

### Host editor

- Add an Event page entry to Manage event for Suite hosts. Begin with the
  existing title, date, location and invitation theme.
- Use a section list with edit, show/hide and reorder controls. Keep the
  guest preview alongside the controls on desktop and offer a phone preview.
- Provide a draft state, explicit Publish or Update action, and a link to
  the published page. Warn about unpublished changes before leaving.
- Keep permissions aligned with existing invitation ownership and co-host
  access. Define which co-hosts can publish before implementation.
- If Suite access ends, preserve page content and offer a clear read-only
  state. Published guest access is paused until Suite is restored.

The study demonstrates hierarchy and editing interactions. Production
sections should use structured schedule items and FAQ pairs, with validation,
accessible controls, and independent Event Page visibility.

## Product distinction

The invitation card is the crafted announcement: personal, visual, and quick to
share. The event page is the practical hub: it answers questions, builds
interest, and helps guests take part before and during the event.

| Invitation card | Event page |
| --- | --- |
| A designed invitation with the event title, date, and feel | A flexible page with fuller event details, updates, and useful links |
| Best for making the first impression | Best for keeping guests informed |
| Shared as the invitation | Shared as a companion destination linked from the invitation |
| RSVP and basic details | RSVP plus schedule, FAQs, maps, accessibility, dress code, updates, and other event information |

## Suggested guest flow

1. A guest opens the invitation and sees the card design.
2. They RSVP or open the event details.
3. A clear **View event page** link leads to the fuller event hub.
4. Guests can return to the page for current details and host updates.

The event page remains optional. An invitation should work on its own, and
Suite hosts should not have to create an event page.

## Suite plan value

The paid value should come from more control and richer event management, rather
than simply a longer page. Potential Suite features:

- A customisable page with sections hosts can add, reorder, and hide.
- Schedule, venue details, maps, FAQs, travel or accessibility notes, and useful
  links.
- Host updates displayed on the event page.
- Existing Suite RSVP and guest tools surfaced together.
- A shareable page link whose access follows the host's visibility settings.
- A polished layout that carries the invitation's theme through the page
  without making every section look like a card.

## Keep the products distinct

The card remains the beautiful, quick-to-read invitation. The event page is the
practical place guests return to. Keep page building in a separate **Event
page** setup area with its own preview, rather than making the card editor
responsible for the whole page.

## Suggested first release

Available sections include **Schedule, Location, Guest information, Useful
links, FAQs, and Host updates**. Hosts can preview layouts and share published
pages from the editor or guest tools.

## Visibility

The Event Page editor controls public discovery. Public pages show the published
content, event date, and explicitly entered public host and area. Invitation
cards and envelopes require a personal guest link or host access. Existing
pages without an explicit visibility setting remain private until published
as public.
