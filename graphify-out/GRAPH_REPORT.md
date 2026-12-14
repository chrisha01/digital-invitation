# Graph Report - digital-invitation  (2026-12-14)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2138 nodes · 6234 edges · 104 communities (96 shown, 8 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 83 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `202da54f`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- billing.ts
- server.mjs
- rate-limit.ts
- react
- Editor.tsx
- getInvitation
- reminders.ts
- app/page.tsx
- emailSetup
- integration
- Invitation
- auth.ts
- camera.js
- GuideSteps.tsx
- SeatingPlanEditor.tsx
- AppSeatingPlan.tsx
- isConfirmedAttendee
- web-frames.mjs
- email.ts
- AppCardEditor.tsx
- manage.ts
- store.ts
- plan-caps.ts
- next
- storage.ts
- app/i/[id]/page.tsx
- types.ts
- deploy.cjs
- guest-card.tsx
- AppGuestManager.tsx
- package.json
- scripts
- retry/route.ts
- useCopy
- admin-access.ts
- admin-mfa-access.test.ts
- draft-access.ts
- guests/route.ts
- InvitationCard.tsx
- camera-service/package.json
- authPageHref
- seating.ts
- HostDashboard.tsx
- compilerOptions
- HostDashboard
- currentUserFromRequest
- rsvp/route.ts
- ref_node_fs
- LookupResult.tsx
- co-hosts.test.ts
- frame-diff.mjs
- adminAccess
- health/route.ts
- vitest
- NearbyEvents.tsx
- co-host-accept.test.ts
- co-host-grants.ts
- admin/page.tsx
- unlock/route.ts
- sweep-images.ts
- AppTabs.tsx
- app/app/page.tsx
- my-invitations.ts
- plans.test.ts
- db-shrink-images.mjs
- scripts/package.json
- app/app/layout.tsx
- BrandMark
- dependencies
- db-local-up.mjs
- admin-data.ts
- sheet.mjs
- [...key]/route.ts
- HostPanel
- seo-metadata.test.ts
- ref_node_path
- db-use.mjs
- editor-navigation.test.ts
- dev-outbox.ts
- ref_node_crypto
- createEditorSaveQueue
- SiteShell
- verify/page.tsx
- beginPortraitDrag
- Props
- guest-view.ts
- Guest
- objectKey
- browser-security-headers.test.ts
- scheduler.mjs
- charles-design-principles/evals/outcome-review/case.yaml
- charles-polish/evals/outcome-review/case.yaml
- outcome-audit/case.yaml
- outcome-theme/case.yaml
- outcome-editor-review/case.yaml
- [slot]/route.ts
- beginMove
- react-dom
- db-sweep-images.mjs
- sim.sh
- app/app/create/page.tsx
- serverFiles

## God Nodes (most connected - your core abstractions)
1. `next` - 120 edges
2. `getPool()` - 88 edges
3. `getInvitation()` - 68 edges
4. `vitest` - 67 edges
5. `react` - 65 edges
6. `canManage()` - 56 edges
7. `Invitation` - 49 edges
8. `currentUserFromRequest()` - 42 edges
9. `AppSeatingPlan()` - 39 edges
10. `isConfirmedAttendee()` - 39 edges

## Surprising Connections (you probably didn't know these)
- `makeIntent()` --calls--> `getPool()`  [EXTRACTED]
  tests/db/purchases.test.ts → lib/db.ts
- `makeUser()` --calls--> `getPool()`  [EXTRACTED]
  tests/db/purchases.test.ts → lib/db.ts
- `planOf()` --calls--> `getPool()`  [EXTRACTED]
  tests/db/purchases.test.ts → lib/db.ts
- `receipts()` --calls--> `getPool()`  [EXTRACTED]
  tests/db/purchases.test.ts → lib/db.ts
- `handle()` --indirect_call--> `publicOrigin()`  [INFERRED]
  camera-service/server.mjs → scripts/deploy.cjs

## Import Cycles
- None detected.

## Communities (104 total, 8 thin omitted)

### Community 0 - "billing.ts"
Cohesion: 0.05
Nodes (82): dynamic, POST(), dynamic, POST(), AppAccountPage(), dynamic, forgetUser(), apiBase() (+74 more)

### Community 1 - "server.mjs"
Cohesion: 0.06
Nodes (70): assignedPort, cameraPort, cameraUrl(), closeCamera(), commonHeaders(), cookieHeader(), cookieMap(), databaseUrl (+62 more)

### Community 2 - "rate-limit.ts"
Cohesion: 0.06
Nodes (53): dynamic, GET(), dynamic, GET(), signInInstead(), dynamic, GET(), dynamic (+45 more)

### Community 3 - "react"
Cohesion: 0.07
Nodes (44): SampleInvitationPage(), ColorInput(), EnvelopeCard(), FOLD_PATHS, linerStyle(), Postmark(), Props, Seal() (+36 more)

### Community 4 - "Editor.tsx"
Cohesion: 0.08
Nodes (40): AppDesignsPage(), dynamic, applyDesign(), ClaimDraftAction(), DesignGallery(), BACKDROPS, BlocksPreview(), Editor() (+32 more)

### Community 5 - "getInvitation"
Cohesion: 0.12
Nodes (39): dynamic, GET(), ownerOnly(), GET(), AppEditPage(), dynamic, AppGuestPage(), dynamic (+31 more)

### Community 6 - "reminders.ts"
Cohesion: 0.10
Nodes (39): DELETE(), dynamic, managed(), POST(), PUT(), AUDIENCES, dynamic, POST() (+31 more)

### Community 7 - "app/page.tsx"
Cohesion: 0.07
Nodes (29): CreateCta(), dynamic, ENVELOPE_FORM_NAMES, ENVELOPE_MOTION_NAMES, EXTRAS, HomePage(), FORM_LABELS, GalleryDesign (+21 more)

### Community 8 - "emailSetup"
Cohesion: 0.11
Nodes (30): dynamic, POST(), dynamic, POST(), dynamic, POST(), dynamic, metadata (+22 more)

### Community 9 - "integration"
Cohesion: 0.05
Nodes (43): name, runs-on, steps, name, runs-on, steps, concurrency, cancel-in-progress (+35 more)

### Community 10 - "Invitation"
Cohesion: 0.08
Nodes (21): AnonymousDraftOverview(), CreateInvitationWorkspace(), DesignChoice, Visibility, DraftVisibilityControl(), Visibility, EventVisibilityToggle(), Visibility (+13 more)

### Community 11 - "auth.ts"
Cohesion: 0.09
Nodes (29): dynamic, POST(), dynamic, POST(), dynamic, POST(), confirmEmail(), digest() (+21 more)

### Community 12 - "camera.js"
Cohesion: 0.13
Nodes (35): app, bindPhotoViewer(), bindRevealCountdown(), clearStagedPhoto(), confirmInApp(), dateText(), dateTimeText(), escape() (+27 more)

### Community 13 - "GuideSteps.tsx"
Cohesion: 0.09
Nodes (22): metadata, socialCard, dynamic, Card, chapters, GuideSteps(), choose(), finishSwipe() (+14 more)

### Community 14 - "SeatingPlanEditor.tsx"
Cohesion: 0.13
Nodes (33): copyPlan(), seatAt(), initials(), permanent(), saveBody(), SaveError, SeatingPlanEditor(), copyPlan() (+25 more)

### Community 15 - "AppSeatingPlan.tsx"
Cohesion: 0.09
Nodes (31): AppSeatingPlan(), addItem(), addTable(), beginMove(), move(), changeItem(), changeSeats(), changeTable() (+23 more)

### Community 16 - "isConfirmedAttendee"
Cohesion: 0.14
Nodes (22): CheckInApprovalError, dynamic, POST(), BarcodeDetectorCtor, BarcodeDetectorLike, CheckInPanel(), exportAttendance(), submit() (+14 more)

### Community 17 - "web-frames.mjs"
Cohesion: 0.11
Nodes (28): a, clampPx(), fmt(), measure(), merge, min, scale, CHROMES (+20 more)

### Community 18 - "email.ts"
Cohesion: 0.11
Nodes (23): POST(), retryGuests(), AUDIENCES, dynamic, POST(), record(), getUserById(), EmailProvider (+15 more)

### Community 19 - "AppCardEditor.tsx"
Cohesion: 0.10
Nodes (23): AppCardEditor(), applySnapshot(), jumpTo(), pickImage(), redo(), seatPortrait(), setInk(), undo() (+15 more)

### Community 20 - "manage.ts"
Cohesion: 0.14
Nodes (18): useManageTools(), consentedGuests(), dueReminders(), emailableGuests(), emailAudienceCounts(), emailTargetsFor(), mailOk(), REMINDER_STATUS (+10 more)

### Community 21 - "store.ts"
Cohesion: 0.12
Nodes (28): dynamic, GET(), isOnlyUser(), createNeonPool(), getPool(), globalForDb, isNeon(), SmsResult (+20 more)

### Community 22 - "plan-caps.ts"
Cohesion: 0.11
Nodes (22): guestsLine(), OfferReason, FaqItem, HOME_FAQ, guestsOnPlan(), LETTER_GUEST_LIMIT, NOTE_GUEST_LIMIT, PLAN_CAPS (+14 more)

### Community 23 - "next"
Cohesion: 0.10
Nodes (13): dynamic, POST(), metadata, dynamic, DeleteInvitationButton(), readSession(), createDraftCredential(), setDraftCookie() (+5 more)

### Community 24 - "storage.ts"
Cohesion: 0.15
Nodes (25): dynamic, POST(), readBoundedBody(), runtime, localObjectRoot(), deleteStoredKey(), EXTENSIONS, imageStorageUsage() (+17 more)

### Community 25 - "app/i/[id]/page.tsx"
Cohesion: 0.15
Nodes (21): alt, contentType, dynamic, Image(), size, dynamic, generateMetadata(), InvitationPage() (+13 more)

### Community 26 - "types.ts"
Cohesion: 0.09
Nodes (19): Design, DesignSample, fontBody, fontHeading, FontOption, FONTS, BackdropPattern, Block (+11 more)

### Community 27 - "deploy.cjs"
Cohesion: 0.13
Nodes (20): assembleRuntime(), buildConfig, buildEnvironment(), copyFile(), copyMigrations(), copyTree(), { createHash }, { execFileSync } (+12 more)

### Community 28 - "guest-card.tsx"
Cohesion: 0.15
Nodes (21): GuestCard(), passCode(), guestToken(), readReplyCookie(), REPLY_COOKIE, scope(), verifyGuestToken(), browser (+13 more)

### Community 29 - "AppGuestManager.tsx"
Cohesion: 0.14
Nodes (19): AppGuestManager(), addGuest(), changeGuests(), patchGuest(), removeGuest(), saveGuest(), toggleCheckIn(), undoRemoval() (+11 more)

### Community 30 - "package.json"
Cohesion: 0.11
Nodes (25): devDependencies, eslint@^9.39.5, eslint-config-next@^15.5.29, @eslint/eslintrc@^3.3.7, @types/node@^22.0.0, @types/pg@^8.23.1, @types/qrcode@^1.5.6, @types/react@^19.0.0 (+17 more)

### Community 31 - "scripts"
Cohesion: 0.08
Nodes (24): scripts, build, check, db:export, db:import, db:import-users, db:local:start, db:local:stop (+16 more)

### Community 32 - "retry/route.ts"
Cohesion: 0.21
Nodes (18): dynamic, POST(), dynamic, Refusal, retryCoHost(), sendingOff, authEmailOrigin(), addCoHostGrant() (+10 more)

### Community 33 - "useCopy"
Cohesion: 0.17
Nodes (12): AnonymousDraftGuestManager(), addGuest(), removeGuest(), updateGuest(), readGuests(), AppShareLink(), CopyFallback(), CopyFallbackProps (+4 more)

### Community 34 - "admin-access.ts"
Cohesion: 0.15
Nodes (19): RFC-4226, AdminUnlockStage, currentOperator(), grantDigest(), Operator, secretTag(), unlockAdmin(), UnlockResult (+11 more)

### Community 35 - "admin-mfa-access.test.ts"
Cohesion: 0.14
Nodes (19): dynamic, POST(), ADMIN_COOKIE, adminCookieOptions(), revokeCurrentAdminGrant(), createUser(), sessionCookieOptions(), { revokeCurrentAdminGrant } (+11 more)

### Community 36 - "draft-access.ts"
Cohesion: 0.19
Nodes (18): dynamic, POST(), DELETE(), dynamic, EDITABLE, PUT(), applyDraftClaim(), claimDraftForUser() (+10 more)

### Community 37 - "guests/route.ts"
Cohesion: 0.18
Nodes (19): APPROVAL_STATUSES, blankGuest(), canManageGuests(), capacityError(), DELETE(), dynamic, GuestCapacityError, GuestCapError (+11 more)

### Community 38 - "InvitationCard.tsx"
Cohesion: 0.14
Nodes (18): between(), CardDrift(), COUNTS, DRIFTS, falling(), fraction(), glint(), mote() (+10 more)

### Community 39 - "camera-service/package.json"
Cohesion: 0.12
Nodes (20): dependencies, @aws-sdk/client-s3@^3.1168.0, @neondatabase/serverless@^1.2.2, pg@^8.23.1, qrcode@^1.5.4, ws@^8.23.1, pg, ws (+12 more)

### Community 40 - "authPageHref"
Cohesion: 0.24
Nodes (15): CheckoutPage(), PlanUpgrade(), buy(), AuthForm(), submit(), introCopy(), Mode, CheckoutButton() (+7 more)

### Community 41 - "seating.ts"
Cohesion: 0.18
Nodes (19): Candidate, clamp(), clampSeats(), clampSpare(), cleanItems(), cleanTables(), emptySeating(), LegacyTable (+11 more)

### Community 42 - "HostDashboard.tsx"
Cohesion: 0.17
Nodes (13): AppManage(), EventUpdates(), GUEST_FILTERS, MergeUndo, STATUS_LABEL, UndoOffer, PlanBadge(), AUDIENCE_LABEL (+5 more)

### Community 43 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 44 - "HostDashboard"
Cohesion: 0.19
Nodes (16): guestStatusLabel(), HostDashboard(), addGuest(), addGuestList(), call(), copy(), copyNumbers(), exportCsv() (+8 more)

### Community 45 - "currentUserFromRequest"
Cohesion: 0.22
Nodes (13): dynamic, MergeUndo, POST(), PUT(), dynamic, POST(), currentUserFromRequest(), both() (+5 more)

### Community 46 - "rsvp/route.ts"
Cohesion: 0.25
Nodes (11): Body, dynamic, POST(), RsvpError, clampCount(), clearParty(), fitsCapacity(), guestForReply() (+3 more)

### Community 47 - "ref_node_fs"
Cohesion: 0.12
Nodes (10): client, connectionString, outDir, client, connectionString, invitations, client, connectionString (+2 more)

### Community 48 - "LookupResult.tsx"
Cohesion: 0.21
Nodes (12): initialState, AdminLookupState, AccountDetails(), LookupResult(), messages, number, planLabel(), recordedAmount() (+4 more)

### Community 49 - "co-hosts.test.ts"
Cohesion: 0.17
Nodes (13): GET(), GET(), SessionUser, invitation, user, acceptRequest(), browser, context() (+5 more)

### Community 50 - "frame-diff.mjs"
Cohesion: 0.13
Nodes (13): a, change, files, first, fps, moving, report, size (+5 more)

### Community 51 - "adminAccess"
Cohesion: 0.22
Nodes (9): lookupAdminAccountAction(), AdminMfaForm(), AdminUnlockPage(), dynamic, metadata, AdminAccess, adminAccess(), lookupAdminAccount() (+1 more)

### Community 52 - "health/route.ts"
Cohesion: 0.17
Nodes (11): classifyFailure(), DbFailureReason, dynamic, GET(), NETWORK_REASONS, POSTGRES_REASONS, probeDatabase(), ProbeTimeoutError (+3 more)

### Community 53 - "vitest"
Cohesion: 0.17
Nodes (8): dynamic, expiry(), GET(), reportingAddress(), responseHeaders, compat, config, vitest

### Community 54 - "NearbyEvents.tsx"
Cohesion: 0.20
Nodes (11): DiscoverPage(), metadata, formatDate(), NearbyEvents(), loadMore(), searchCity(), showAll(), PublicEvent (+3 more)

### Community 55 - "co-host-accept.test.ts"
Cohesion: 0.23
Nodes (11): dynamic, POST(), acceptCoHostGrant(), readCoHostToken(), signature(), link(), mocks, post() (+3 more)

### Community 56 - "co-host-grants.ts"
Cohesion: 0.16
Nodes (11): DELETE(), AddResult, changeGrants(), CoHostGrant, coHostRoster(), GrantRow, removeCoHostGrant(), client (+3 more)

### Community 57 - "admin/page.tsx"
Cohesion: 0.24
Nodes (11): AccountLookup(), AdminPage(), Config(), Count(), dynamic, metadata, number, sections (+3 more)

### Community 58 - "unlock/route.ts"
Cohesion: 0.22
Nodes (11): connectionErrorCodes, dynamic, noStore, POST(), readCode(), reply(), runtime, unlockErrorKind() (+3 more)

### Community 59 - "sweep-images.ts"
Cohesion: 0.26
Nodes (11): authorised(), dynamic, POST(), runtime, pruneJobRuns(), recordSweepRun(), retentionDays(), runSweepJob() (+3 more)

### Community 60 - "AppTabs.tsx"
Cohesion: 0.36
Nodes (7): AppError(), InvitationNotFound(), AppNotFound(), AppPanel(), AppTabs(), TABS, TabsWhenHidden()

### Community 61 - "app/app/page.tsx"
Cohesion: 0.23
Nodes (7): AppHomePage(), dynamic, InvitationGroups(), InvitationList(), InvitationListSkeleton(), RefreshDraftList(), MyInvitation

### Community 62 - "my-invitations.ts"
Cohesion: 0.26
Nodes (9): myInvitations(), withRoles(), listInvitations(), listSharedInvitations(), toSummary(), InvitationSummary, polarSettings, renderHome() (+1 more)

### Community 63 - "plans.test.ts"
Cohesion: 0.17
Nodes (8): mutateInvitation(), withCoHosts(), attempt(), database, makeTextable(), makeUser(), owned(), seedOwned()

### Community 64 - "db-shrink-images.mjs"
Cohesion: 0.19
Nodes (8): client, connectionString, dryRun, encodeJpeg(), QUALITIES, resized(), shrink(), SLOTS

### Community 65 - "scripts/package.json"
Cohesion: 0.20
Nodes (11): dependencies, playwright-core@1.63.0, sharp@0.35.5, description, engines, node, name, private (+3 more)

### Community 66 - "app/app/layout.tsx"
Cohesion: 0.26
Nodes (7): AppLayout(), dynamic, metadata, NavIndicator(), Loading(), { pathname }, shell()

### Community 67 - "BrandMark"
Cohesion: 0.26
Nodes (6): AcceptCoHost(), CoHostPage(), dynamic, metadata, GuestInvitationNotFound(), BrandMark()

### Community 68 - "dependencies"
Cohesion: 0.17
Nodes (12): dependencies, jsqr@^1.4.0, next@^15.0.0, pg@^8.23.1, react@^19.0.0, react-dom@^19.0.0, standardwebhooks@^1.3.0, ws@^8.23.1 (+4 more)

### Community 69 - "db-local-up.mjs"
Cohesion: 0.17
Nodes (7): BIN, child, DATA, LOG, pgCtl, PORT, ROOT

### Community 70 - "admin-data.ts"
Cohesion: 0.24
Nodes (8): AdminLookupResult, AdminOverview, Found, getAdminOverview(), inAdminTransaction(), Query, db, database

### Community 71 - "sheet.mjs"
Cohesion: 0.20
Nodes (9): a, dir, duration, files, filters, fps, start, step (+1 more)

### Community 72 - "[...key]/route.ts"
Cohesion: 0.36
Nodes (8): dynamic, GET(), IMAGE_TYPES, runtime, canViewInvitation(), verifiedInvitationGuest(), getStoredImage(), isExpiredInvitationDraft()

### Community 73 - "HostPanel"
Cohesion: 0.38
Nodes (5): CreateError(), CreateNotFound(), HostError(), HostNotFound(), HostPanel()

### Community 74 - "seo-metadata.test.ts"
Cohesion: 0.24
Nodes (5): metadata, SITE_IMAGE, viewport, robots(), parent

### Community 75 - "ref_node_path"
Cohesion: 0.40
Nodes (7): deleteLocalObject(), getLocalObject(), listLocalObjects(), visit(), LocalObjectInfo, objectPath(), putLocalObject()

### Community 76 - "db-use.mjs"
Cohesion: 0.20
Nodes (5): activeIndex, lines, neonIndex, next, updated

### Community 77 - "editor-navigation.test.ts"
Cohesion: 0.20
Nodes (5): assign, find(), Props, reload, stubs

### Community 78 - "dev-outbox.ts"
Cohesion: 0.36
Nodes (7): DevelopmentInboxPage(), dynamic, DevOutboxMessage, localOutboxConfigured(), outboxDirectory(), readLocalOutbox(), writeLocalOutboxMessage()

### Community 79 - "ref_node_crypto"
Cohesion: 0.39
Nodes (6): cameraOrigin(), cameraServiceOrigin(), CameraTicket, createCameraTicket(), guestCameraUrl(), integrationSecret()

### Community 80 - "createEditorSaveQueue"
Cohesion: 0.42
Nodes (7): createEditorSaveQueue(), cancelScheduled(), drain(), edit(), flush(), deferred(), setup()

### Community 81 - "SiteShell"
Cohesion: 0.46
Nodes (4): RootError(), GlobalError(), RootNotFound(), SiteShell()

### Community 82 - "verify/page.tsx"
Cohesion: 0.32
Nodes (4): dynamic, metadata, VerifyPage(), VerifyForm()

### Community 83 - "beginPortraitDrag"
Cohesion: 0.29
Nodes (6): clamp(), beginDrag(), move(), beginPortraitDrag(), move(), place()

### Community 85 - "guest-view.ts"
Cohesion: 0.39
Nodes (7): guestFacing(), imageSource(), replyCompanions(), SavedReplyGuest, findSeat(), privateImageUrl(), EventUpdate

### Community 86 - "Guest"
Cohesion: 0.38
Nodes (6): count(), guestFromCopy(), STATUSES, text(), Guest, RsvpStatus

### Community 87 - "objectKey"
Cohesion: 0.52
Nodes (6): discardImages(), WithImages, deleteImage(), objectKey(), isImageReferenced(), listImageUrls()

### Community 88 - "browser-security-headers.test.ts"
Cohesion: 0.33
Nodes (3): nextConfig, reportOnlyCsp, Rules

### Community 89 - "scheduler.mjs"
Cohesion: 0.33
Nodes (4): base, graceHours, minutes, secret

### Community 90 - "charles-design-principles/evals/outcome-review/case.yaml"
Cohesion: 0.40
Nodes (4): context, add_dirs, name, schema_version

### Community 91 - "charles-polish/evals/outcome-review/case.yaml"
Cohesion: 0.40
Nodes (4): context, add_dirs, name, schema_version

### Community 92 - "outcome-audit/case.yaml"
Cohesion: 0.40
Nodes (4): context, add_dirs, name, schema_version

### Community 93 - "outcome-theme/case.yaml"
Cohesion: 0.40
Nodes (4): context, add_dirs, name, schema_version

### Community 94 - "outcome-editor-review/case.yaml"
Cohesion: 0.40
Nodes (4): context, add_dirs, name, schema_version

### Community 95 - "[slot]/route.ts"
Cohesion: 0.50
Nodes (3): dynamic, Slot, SLOTS

### Community 96 - "beginMove"
Cohesion: 0.50
Nodes (3): clamp(), beginMove(), move()

## Knowledge Gaps
- **4 isolated node(s):** `RFC-5545`, `RFC-4226`, `RFC-6238`, `RFC-6238`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 735 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `next` to `billing.ts`, `rate-limit.ts`, `Editor.tsx`, `getInvitation`, `reminders.ts`, `app/page.tsx`, `emailSetup`, `Invitation`, `auth.ts`, `GuideSteps.tsx`, `SeatingPlanEditor.tsx`, `AppSeatingPlan.tsx`, `isConfirmedAttendee`, `email.ts`, `AppCardEditor.tsx`, `store.ts`, `storage.ts`, `app/i/[id]/page.tsx`, `types.ts`, `guest-card.tsx`, `AppGuestManager.tsx`, `package.json`, `retry/route.ts`, `useCopy`, `admin-access.ts`, `admin-mfa-access.test.ts`, `draft-access.ts`, `guests/route.ts`, `authPageHref`, `HostDashboard.tsx`, `currentUserFromRequest`, `rsvp/route.ts`, `adminAccess`, `health/route.ts`, `NearbyEvents.tsx`, `co-host-accept.test.ts`, `admin/page.tsx`, `unlock/route.ts`, `sweep-images.ts`, `AppTabs.tsx`, `app/app/page.tsx`, `plans.test.ts`, `app/app/layout.tsx`, `BrandMark`, `dependencies`, `HostPanel`, `seo-metadata.test.ts`, `dev-outbox.ts`, `SiteShell`, `verify/page.tsx`, `app/app/create/page.tsx`?**
  _High betweenness centrality (0.169) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `getInvitation()` (e.g. with `invitation-cache.ts` and `private-visibility-images.test.ts`) actually correct?**
  _`getInvitation()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `RFC-5545`, `RFC-4226`, `RFC-6238` to the rest of the system?**
  _4 weakly-connected nodes found - possible missing edges._
- **Should `billing.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.053211351755041075 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `vitest` to `billing.ts`, `rate-limit.ts`, `react`, `Editor.tsx`, `reminders.ts`, `app/page.tsx`, `emailSetup`, `auth.ts`, `GuideSteps.tsx`, `isConfirmedAttendee`, `email.ts`, `manage.ts`, `plan-caps.ts`, `next`, `app/i/[id]/page.tsx`, `deploy.cjs`, `guest-card.tsx`, `package.json`, `retry/route.ts`, `admin-access.ts`, `admin-mfa-access.test.ts`, `draft-access.ts`, `guests/route.ts`, `rsvp/route.ts`, `ref_node_fs`, `LookupResult.tsx`, `co-hosts.test.ts`, `adminAccess`, `health/route.ts`, `co-host-accept.test.ts`, `admin/page.tsx`, `unlock/route.ts`, `app/app/page.tsx`, `my-invitations.ts`, `plans.test.ts`, `app/app/layout.tsx`, `admin-data.ts`, `seo-metadata.test.ts`, `ref_node_path`, `editor-navigation.test.ts`, `ref_node_crypto`, `createEditorSaveQueue`, `browser-security-headers.test.ts`, `react-dom`?**
  _High betweenness centrality (0.102) - this node is a cross-community bridge._
- **Should `server.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.06233062330623306 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `Editor.tsx`, `reminders.ts`, `app/page.tsx`, `Invitation`, `GuideSteps.tsx`, `SeatingPlanEditor.tsx`, `AppSeatingPlan.tsx`, `isConfirmedAttendee`, `AppCardEditor.tsx`, `manage.ts`, `plan-caps.ts`, `next`, `app/i/[id]/page.tsx`, `AppGuestManager.tsx`, `package.json`, `useCopy`, `InvitationCard.tsx`, `authPageHref`, `HostDashboard.tsx`, `LookupResult.tsx`, `adminAccess`, `NearbyEvents.tsx`, `AppTabs.tsx`, `app/app/page.tsx`, `app/app/layout.tsx`, `BrandMark`, `dependencies`, `editor-navigation.test.ts`, `verify/page.tsx`, `react-dom`?**
  _High betweenness centrality (0.064) - this node is a cross-community bridge._