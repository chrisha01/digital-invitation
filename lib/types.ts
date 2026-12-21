export type TextLayer = {
  id: string;
  name: string;
  text: string;
  font: string;

  /** font size in cqw (percent of card width) */
  size: number;
  color: string;
  weight: number;
  italic: boolean;
  uppercase: boolean;
  /** letter spacing in em */
  tracking: number;
  lineHeight: number;
  align: 'left' | 'center' | 'right';
  /** left edge in % of card width */
  x: number;
  /** top edge in % of card height */
  y: number;
  width: number;
  visible: boolean;
};

/** Animated artwork that drifts across the card. */
export type DriftId = 'leaves' | 'petals' | 'confetti' | 'sparkle' | 'motes' | 'snow';

/** Silhouette of the frame around a card portrait. */
export type PortraitShape = 'circle' | 'arch' | 'oval' | 'soft';

export type Card = {
  background: string;
  ink: string;
  accent: string;
  motif: string | null;
  border: 'none' | 'rule' | 'double' | 'frame';
  borderColor: string;
  photo: string | null;
  photoOpacity: number;
  /** A portrait framed in a shape, set above the host names. */
  portrait?: string | null;
  portraitShape?: PortraitShape;
  /** frame width in cqw (percent of card width) */
  portraitSize?: number;
  /** centre of the frame in % of the card; missing = centred above the host names */
  portraitX?: number;
  portraitY?: number;
  /** `null` = deliberately still; missing = follow the design's motion */
  drift?: DriftId | null;
  layers: TextLayer[];
};

/** Starting typography composition applied to a newly created template. */
export type CardLayout = 'classic' | 'editorial' | 'poster' | 'program' | 'letter';

export type LinerPattern = 'none' | 'solid' | 'stripe' | 'dots' | 'scallop' | 'bloom' | 'herringbone' | 'gingham' | 'stars' | 'vine' | 'waves' | 'marble';

/** Silhouette of the closing flap. */
export type FlapShape = 'pointed' | 'rounded' | 'flat';

/** Physical envelope construction used by a design template. */
export type EnvelopeForm = 'classic' | 'gatefold' | 'belly-band' | 'square' | 'folio' | 'slipcase' | 'ribbon-wrap';

/** Independent renderer family for a premium stationery template. */
export type EnvelopeTemplateId =
  | 'immersive-imperial-vault'
  | 'immersive-celestial-letter'
  | 'immersive-secret-garden'
  | 'immersive-grand-theatre'
  | 'immersive-crystal-chamber'
  | 'immersive-japanese-puzzle'
  | 'opera-gatefold'
  | 'vellum-belly-band'
  | 'square-mailer'
  | 'saltwater-folio'
  | 'picture-house'
  | 'satin-ribbon-keepsake'
  | 'botanical-banquet'
  | 'citrus-postcard-picnic'
  | 'moonrise-correspondence'
  | 'botanical-romance'
  | 'halloween-window'
  | 'lunar-red-packet'
  | 'diwali-lantern'
  | 'eid-accordion'
  | 'diploma-scroll'
  | 'spring-petal-fold'
  | 'bunny-post'
  | 'picnic-pocket'
  | 'party-pop-carton'
  | 'little-sprout-packet'
  | 'star-mail'
  | 'heirloom-folio'
  | 'silk-veil'
  | 'grand-affair'
  | 'secret-garden'
  | 'postmark-letter'
  | 'sculpture-lock'
  | 'celestial-aperture'
  | 'wonderland-theatre'
  | 'origami-star'
  | 'epoque-lace';

/** Surface of the paper stock. */
export type PaperTexture = 'smooth' | 'laid' | 'grain' | 'cotton' | 'linen' | 'hammered' | 'speckled' | 'vellum';

/** What holds the flap shut. */
export type SealStyle = 'none' | 'monogram' | 'rosette' | 'floral' | 'crest' | 'heart' | 'star';

/** How the envelope opens when a guest taps it. */
export type EnvelopeAnimation = 'classic' | 'quick' | 'slow' | 'wide' | 'gatefold' | 'band' | 'pop' | 'folio' | 'slide' | 'untie' | 'botanical-unfold' | 'bunny-unfurl' | 'picnic-unpack' | 'party-pop' | 'seed-sprout' | 'starburst-fold' | 'heirloom-turn' | 'veil-slip' | 'grand-open' | 'garden-doors' | 'letter-unfold' | 'sculpture-release' | 'celestial-turn' | 'theatre-rise' | 'origami-unfold' | 'lace-unveil';

export type Envelope = {
  enabled: boolean;
  /** Missing on saved invitations created before envelope forms were added. */
  form?: EnvelopeForm;
  /** Optional independent renderer; absent means use the legacy form renderer. */
  templateId?: EnvelopeTemplateId;
  color: string;
  flap: FlapShape;
  texture: PaperTexture;
  seal: SealStyle;
  sealColor: string;
  /** Missing on older invitations means keep the existing host initial. */
  showSealInitial?: boolean;
  linerPattern: LinerPattern;
  linerColor: string;
  linerColor2: string;
  stamp: string;
  stampColor: string;
  font: string;
  openAnimation: EnvelopeAnimation;
  returnAddress: string;
};

export type BackdropPattern = 'plain' | 'paper' | 'linen' | 'gradient' | 'confetti' | 'sunburst' | 'botanical' | 'stars' | 'marble' | 'gingham' | 'arches' | 'ribbons' | 'upload';

export type Backdrop = {
  pattern: BackdropPattern;
  color1: string;
  color2: string;
  image: string | null;
};

export type Question = {
  id: string;
  label: string;
  type: 'text' | 'choice';
  options: string[];
  required: boolean;
};

export type EventSettings = {
  collectRsvp: boolean;
  /** Missing is treated as link-only for invitations created before discovery. */
  visibility?: 'link-only' | 'private' | 'public';
  /** New yes replies need host approval; missing keeps legacy auto-approval. */
  requireApproval?: boolean;
  /** Guests may opt into a waitlist when capacity is full. */
  waitlistEnabled?: boolean;
  showGuestList: boolean;
  allowPlusOnes: boolean;
  maxPlusOnes: number;
  capacity: number | null;
  deadline: string | null;
  headcount: boolean;
  /** ask guests for a mobile number when they reply; missing = on */
  textUpdates?: boolean;
  questions: Question[];
};

export type PageStyle = {
  background: string;
  text: string;
  accent: string;
  fontBody: string;
  fontHeading: string;
};

export type Block = {
  id: string;
  type: 'note' | 'schedule' | 'link';
  title: string;
  body: string;
  url: string;
};

export type EventDetails = {
  title: string;
  host: string;
  timeZone?: string;
  startsAt: string;
  endsAt: string;
  location: string;
  address: string;
  description: string;
  dressCode: string;
  guestInfo?: GuestInfo;
};

/** A host-curated suggestion. It does not represent a reservation or purchase. */
export type GuestGift = {
  id: string;
  url: string;
  title?: string;
  siteName?: string;
  image?: string;
  note?: string;
  quantity?: number;
  priority?: 'favorite' | 'normal';
};

export type GuestInfo = {
  giftNote?: string;
  registryUrl?: string;
  registryImage?: string;
  registryTitle?: string;
  registrySiteName?: string;
  gifts?: GuestGift[];
  parking?: string;
  accessibility?: string;
  customDetails?: Array<{ id: string; label: string; value: string }>;
};

/** Silhouette of a table on the seating plan. */
export type SeatShape = 'round' | 'long' | 'square';

export type SeatTable = {
  id: string;
  name: string;
  shape: SeatShape;
  /** seats at this table, whatever the party sizes put in them */
  seats: number;
  /** centre of the table in % of the plan floor */
  x: number;
  y: number;
  /** one entry per chair, around the table in order; null is a free chair */
  chairs: (string | null)[];
  /** degrees clockwise; chairs turn with the table */
  rotation?: number;
  /** chairs kept free for late plus-ones (drawn dashed, not seatable) */
  spare?: number;
};

/** Silhouette of a venue feature drawn on the floor. */
export type VenueShape = 'rect' | 'round' | 'soft';

/** Anything that is not seating: a stage, a bar, a dance floor, a door. */
export type VenueItem = {
  id: string;
  label: string;
  shape: VenueShape;
  /** size in % of the floor */
  w: number;
  h: number;
  /** centre in % of the floor */
  x: number;
  y: number;
  rotation: number;
};

export type SeatingPlan = {
  tables: SeatTable[];
  items?: VenueItem[];
  /** party size each seated guest held when they were placed, for drift detection */
  snapshot?: Record<string, number>;
  /** the hosts have signed off; guests see their table only once true */
  finalized?: boolean;
  updatedAt?: string;
};

export type RsvpStatus = 'invited' | 'yes' | 'no' | 'maybe';
export type RsvpApprovalStatus = 'pending' | 'approved' | 'waitlisted' | 'declined';

/** Which consented guests a text blast goes to. */
export type TextAudience = 'attending' | 'pending' | 'all';

export type TextBlast = {
  id: string;
  body: string;
  audience: TextAudience;
  sentAt: string;
  /** consented guests the message was aimed at */
  recipients: number;
  /** Legacy records used this for provider acceptance, never handset delivery. */
  delivered?: number;
  queued?: number;
  unknown?: number;
  failed: number;
  status: 'sent' | 'queued' | 'unknown' | 'partial' | 'failed' | 'not-configured';
  detail?: string;
};

/** A guest a blast could not reach, kept so a retry sends to them alone. */
export type EmailFailure = {
  guestId: string;
  name: string;
  reason: string;
};

export type EmailBlast = {
  id: string;
  subject: string;
  body: string;
  /** absent on a one-off notice such as the co-host email */
  audience?: TextAudience;
  /** a co-host notice is not a blast to guests */
  kind?: 'co-host';
  /** who a one-off notice went to; absent on a blast to many guests */
  recipient?: string;
  /** whether the original send appended each guest's personal link */
  includeLinks?: boolean;
  /** Submissions the provider may have accepted; never included in the retry list. */
  unknown?: number;
  /** the guests still owed this message; absent on a send that reached everyone */
  failures?: EmailFailure[];
  sentAt: string;
  /** guests with an address the message was aimed at */
  recipients: number;
  delivered: number;
  failed: number;
  status: 'sent' | 'partial' | 'failed' | 'not-configured';
  detail?: string;
};

export type EventUpdate = {
  id: string;
  message: string;
  createdAt: string;
};

export type Guest = {
  id: string;
  name: string;
  email: string;
  /** party the guest belongs to, e.g. "The Alvarez family" */
  household?: string;
  /** anything the kitchen should know */
  dietary?: string;
  /** step-free access, seating, quiet room, … */
  accessibility?: string;
  /** mobile number given for event updates */
  phone?: string;
  /** explicit permission to receive text messages */
  smsConsent?: boolean;
  tag: string;
  status: RsvpStatus;
  /** Missing is treated as approved for existing yes replies. */
  approvalStatus?: RsvpApprovalStatus;
  plusOnes: number;
  adults: number;
  children: number;
  answers: Record<string, string>;
  message: string;
  respondedAt: string | null;
  /** set on a plus-one row: the guest whose invitation brought them */
  companionOf?: string | null;
  /** when the door team scanned them in */
  checkedInAt?: string | null;
  /** who on the door team scanned them in */
  checkedInBy?: string;
};

/** Who a reminder asks for a reply. */
export type ReminderAudience = 'pending' | 'maybe' | 'all';

/** A nudge to guests who have not replied yet. */
export type Reminder = {
  id: string;
  sendAt: string;
  audience: ReminderAudience;
  channel: 'email' | 'text';
  createdAt: string;
  status: 'scheduled' | 'queued' | 'unknown' | 'sent' | 'partial' | 'failed' | 'not-configured';
  /** claim token: only the request that set this may send the reminder */
  sendingId?: string;
  /** when the claim was taken, so a crashed send can be retried later */
  claimedAt?: string;
  sentAt?: string;
  recipients?: number;
  delivered?: number;
  queued?: number;
  unknown?: number;
  failed?: number;
  detail?: string;
};

export type Invitation = {
  id: string;
  /** Separate draft and published snapshots for the Event Page. */
  eventPage?: import('./event-page').EventPageState;
  /** Host-managed discussion, excluded from public invitation projections. */
  guestDiscussion?: import('./guest-discussion').GuestDiscussion;
  /** account that owns it; missing on invitations made before accounts existed */
  ownerId?: string;
  /** co-host emails that can see replies and seat guests */
  /** Display only; never authorizes management. */
  collaborators?: string[];
  pendingCollaborators?: string[];
  /** Internal account IDs, derived from accepted grants by the store. */
  collaboratorAccountIds?: string[];
  createdAt: string;
  updatedAt: string;
  designSlug: string;
  /** internal title used in the dashboard */
  title: string;
  /** subject line shown in inboxes / on the envelope when a guest has no name */
  subject: string;
  card: Card;
  envelope: Envelope;
  backdrop: Backdrop;
  event: EventDetails;
  settings: EventSettings;
  /** Approximate area and venue point used only for explicit public discovery. */
  discoverability?: {
    area: string;
    latitude?: number;
    longitude?: number;
  };
  page: PageStyle;
  blocks: Block[];
  guests: Guest[];
  /** missing on invitations saved before seating was drawn */
  seating?: SeatingPlan;
  /** text updates already sent, newest last */
  texts?: TextBlast[];
  emails?: EmailBlast[];
  /** scheduled RSVP nudges */
  reminders?: Reminder[];
  /** Short host announcements shown on the guest page; newest last. */
  updates?: EventUpdate[];
};

export type InvitationSummary = {
  id: string;
  /** Account display name of the invitation owner, when available to a co-host. */
  ownerName?: string;
  title: string;
  designSlug: string;
  updatedAt: string;
  startsAt: string;
  location: string;
  guestCount: number;
  /** Guests who have answered yes, no, or maybe. */
  repliedCount: number;
  yesCount: number;
  maybeCount: number;
  checkedIn: number;
  /** heads expected, counting parties and plus-ones */
  headcount: number;
  preview: string;
};

export type RsvpPayload = {
  name: string;
  email: string;
  phone?: string;
  smsConsent?: boolean;
  attending: 'yes' | 'no' | 'maybe';
  plusOnes: number;
  adults: number;
  children: number;
  answers: Record<string, string>;
  message: string;
  guestId?: string;
};
