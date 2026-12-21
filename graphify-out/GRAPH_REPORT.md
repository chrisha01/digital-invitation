# Graph Report - digital-invitation  (2026-12-20)

## Corpus Check
- 627 files · ~450,890 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 29 file(s) not represented in the graph (top: .zip 9, .toml 7, (none) 5)

## Summary
- 3961 nodes · 12190 edges · 149 communities (124 shown, 25 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 122 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `05510cfa`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- GuideSteps.tsx
- next
- DistinctEnvelopeTemplates.tsx
- frame-diff.mjs
- useCopy
- next
- app/app/page.tsx
- auth-destination.ts
- WorkspaceMotion.tsx
- App.tsx
- seating.ts
- app/page.tsx
- getPool
- beginMove
- admin-access.ts
- GatherlyMoments.tsx
- BrandMark
- defaults.ts
- InvitationEditor.tsx
- uploadImage
- bayadgate-checkout.ts
- mobile/package.json
- billing.ts
- Guest
- google-play.ts
- mobileUserFromRequest
- mobileUserFromRequest
- next
- appOrigin
- integration
- deploy.cjs
- apiOrigin
- discussion/route.ts
- ref_node_fs
- ImmersiveScene.tsx
- SeatingPlan.tsx
- Editor.tsx
- bayadgate.ts
- store.ts
- camera.js
- db-local-up.mjs
- AppGuestManager.tsx
- Invitation
- checkout-intents.ts
- CreateInvitationWorkspace.tsx
- guest-management-handlers.ts
- auth.ts
- rateGate
- Invitation
- app/EventPageEditor.tsx
- QuickInvitationSetup.tsx
- account/page.tsx
- AppCardEditor
- ref_pg
- event-page-requests.ts
- StationeryPreview.tsx
- LookupResult.tsx
- polar-checkout.ts
- server.mjs
- stationery-bridge.tsx
- vitest
- EventPageEditor
- package.json
- scripts
- health/route.ts
- mobile/invitations/[id]/guests/route.ts
- event-page-themes.ts
- admin-mfa-access.test.ts
- GuestDiscussion.tsx
- EventPageView.tsx
- parseEventPage
- expo
- email.ts
- EventPageExtrasEditor.tsx
- co-hosts.test.ts
- google-id-token.test.ts
- mobile-design-settings.ts
- adminAccess
- ref_node_crypto
- sweep-images.ts
- devDependencies
- mutateInvitation
- compilerOptions
- HostMessages.tsx
- camera-service/package.json
- unlock/route.ts
- retry/route.ts
- co-hosts.test.ts
- GatherlyIcon
- storage.ts
- event-page-editor-auth.ts
- EdgeSwipeBack
- event-pages/[id]/route.ts
- SetupGuideVisual.tsx
- db-shrink-images.mjs
- scripts/package.json
- InvitationCard.tsx
- HostDashboard
- web-frames.mjs
- return/page.tsx
- Props
- InformationPage.tsx
- sheet.mjs
- PanelPosition
- host-notifications.ts
- admin-data.ts
- dispatchHostPush
- useSetupGuide
- ref_node_path
- Props
- edges.mjs
- delete/page.tsx
- SetupGuide.tsx
- scheduler.mjs
- charles-design-principles/evals/outcome-review/case.yaml
- charles-polish/evals/outcome-review/case.yaml
- outcome-audit/case.yaml
- outcome-theme/case.yaml
- outcome-editor-review/case.yaml
- eslint.config.mjs
- GuestManager
- mobile/tsconfig.json
- PublishingSettings
- MarkerProps
- device/route.ts
- db-use.mjs
- guest-merge.ts
- scripts
- db-sweep-images.mjs
- sim.sh
- browser-security-headers.test.ts
- Props
- host/layout.tsx
- LauncherDock
- app/share-image/route.tsx
- Props
- serverFiles
- Props
- dispatch-host-push.mjs

## God Nodes (most connected - your core abstractions)
1. `next` - 194 edges
2. `getPool()` - 147 edges
3. `getInvitation()` - 120 edges
4. `canManage()` - 108 edges
5. `ownerPlan()` - 74 edges
6. `vitest` - 68 edges
7. `mobileUserFromRequest()` - 66 edges
8. `Invitation` - 63 edges
9. `rateGate()` - 61 edges
10. `react-native` - 56 edges

## Surprising Connections (you probably didn't know these)
- `Card` --calls--> `GuestCard()`  [EXTRACTED]
  tests/db/routes.test.ts → app/i/[id]/guest-card.tsx
- `makeTextable()` --calls--> `mutateInvitation()`  [EXTRACTED]
  tests/db/plans.test.ts → lib/store.ts
- `AppSeatingPlan()` --indirect_call--> `isConfirmedAttendee()`  [INFERRED]
  components/app/AppSeatingPlan.tsx → lib/rsvp-status.ts
- `SeatingPlanEditor()` --indirect_call--> `isConfirmedAttendee()`  [INFERRED]
  components/SeatingPlanEditor.tsx → lib/rsvp-status.ts
- `stored()` --calls--> `getPool()`  [EXTRACTED]
  tests/db/routes.test.ts → lib/db.ts

## Import Cycles
- None detected.

## Communities (149 total, 25 thin omitted)

### Community 0 - "GuideSteps.tsx"
Cohesion: 0.05
Nodes (49): metadata, SampleInvitationPage(), socialCard, dynamic, GiftLinkCard(), GiftLinkList(), formatWhen(), GuestView() (+41 more)

### Community 1 - "next"
Cohesion: 0.06
Nodes (46): Accounts, joinedDate, number, dynamic, GET(), POST(), dynamic, headers (+38 more)

### Community 2 - "DistinctEnvelopeTemplates.tsx"
Cohesion: 0.05
Nodes (54): EnvelopeCard(), FOLD_PATHS, linerStyle(), Postmark(), Props, Seal(), StampArt(), BotanicalRomance() (+46 more)

### Community 3 - "frame-diff.mjs"
Cohesion: 0.13
Nodes (13): a, change, files, first, fps, moving, report, size (+5 more)

### Community 4 - "useCopy"
Cohesion: 0.12
Nodes (20): AnonymousDraftGuestManager(), addGuest(), removeGuest(), updateGuest(), readGuests(), AnonymousDraftOverview(), AppShareLink(), EventPageShare() (+12 more)

### Community 5 - "next"
Cohesion: 0.10
Nodes (33): Context, dynamic, EventPageEditorRoute(), AppGuestPage(), dynamic, AppInvitationPage(), dynamic, STATUS_LABEL (+25 more)

### Community 6 - "app/app/page.tsx"
Cohesion: 0.06
Nodes (42): AppHomePage(), dynamic, InvitationGroups(), hasDate(), isDraft(), InvitationList(), alt, contentType (+34 more)

### Community 7 - "auth-destination.ts"
Cohesion: 0.11
Nodes (28): CheckoutPage(), dynamic, metadata, ResetPage(), dynamic, metadata, SignInPage(), dynamic (+20 more)

### Community 8 - "WorkspaceMotion.tsx"
Cohesion: 0.05
Nodes (86): fallbackZones, s, Settings, HostNotification, Roster, s, ensureContentRules(), s (+78 more)

### Community 9 - "App.tsx"
Cohesion: 0.06
Nodes (53): App(), Button(), dateLabel(), DetailMode, Explore(), loadMore(), Heading(), InvitationCard() (+45 more)

### Community 10 - "seating.ts"
Cohesion: 0.06
Nodes (83): AppSeatingPlan(), addItem(), addTable(), beginMove(), move(), changeItem(), changeSeats(), changeTable() (+75 more)

### Community 11 - "app/page.tsx"
Cohesion: 0.10
Nodes (22): CreateCta(), dynamic, ENVELOPE_FORM_NAMES, ENVELOPE_MOTION_NAMES, EXTRAS, FEATURED_DESIGN_SLUGS, HomePage(), CategoryNav() (+14 more)

### Community 12 - "getPool"
Cohesion: 0.09
Nodes (31): dynamic, error(), GET(), headers, PATCH(), dynamic, GET(), POST() (+23 more)

### Community 13 - "beginMove"
Cohesion: 0.50
Nodes (3): clamp(), beginMove(), move()

### Community 14 - "admin-access.ts"
Cohesion: 0.16
Nodes (18): RFC-4226, AdminUnlockStage, currentOperator(), Operator, OperatorCookies, secretTag(), unlockAdmin(), UnlockResult (+10 more)

### Community 15 - "GatherlyMoments.tsx"
Cohesion: 0.06
Nodes (35): CoHostAccess(), change(), remove(), request(), FloatingBackFrame(), FloatingInvitationFrame(), ScrollContent(), Action() (+27 more)

### Community 16 - "BrandMark"
Cohesion: 0.12
Nodes (15): AcceptCoHost(), CoHostPage(), dynamic, metadata, CreateError(), CreateNotFound(), RootError(), GlobalError() (+7 more)

### Community 17 - "defaults.ts"
Cohesion: 0.07
Nodes (49): GET(), DesignConflict, InvitationNotFound, PATCH(), AppDesignsPage(), dynamic, dynamic, StationeryLabPage() (+41 more)

### Community 18 - "InvitationEditor.tsx"
Cohesion: 0.10
Nodes (21): labels, EventSuggestion, EventAssist(), fields, s, availableZones(), commonZones, deviceZone() (+13 more)

### Community 19 - "uploadImage"
Cohesion: 0.11
Nodes (22): EventPageExtrasEditor(), upload(), GiftLinkPreviewControl(), addImage(), Preview, storePreviewImage(), Gift, GiftListEditor() (+14 more)

### Community 20 - "bayadgate-checkout.ts"
Cohesion: 0.14
Nodes (31): dynamic, POST(), dynamic, headers, POST(), dynamic, GET(), headers (+23 more)

### Community 21 - "mobile/package.json"
Cohesion: 0.04
Nodes (55): { defineConfig }, expoConfig, dependencies, expo@~58.1.4, expo-blur@~58.0.7, expo-constants@~58.0.16, expo-font@~58.0.12, expo-iap@^6.7.4 (+47 more)

### Community 22 - "billing.ts"
Cohesion: 0.14
Nodes (27): dynamic, POST(), Environment, Fields, fields(), fixedPrice(), payableCheckout(), PLAN_PRICES (+19 more)

### Community 23 - "Guest"
Cohesion: 0.08
Nodes (40): AppManage(), EventUpdates(), PlanUpgrade(), GUEST_FILTERS, MergeUndo, STATUS_LABEL, UndoOffer, useManageTools() (+32 more)

### Community 24 - "google-play.ts"
Cohesion: 0.14
Nodes (26): dynamic, POST(), reply(), dynamic, GET(), headers, POST(), reply() (+18 more)

### Community 25 - "mobileUserFromRequest"
Cohesion: 0.08
Nodes (51): dynamic, GET(), dynamic, POST(), dynamic, GET(), notFound(), runtime (+43 more)

### Community 26 - "mobileUserFromRequest"
Cohesion: 0.07
Nodes (59): dynamic, GET(), POST(), reply(), dynamic, PageConflict, POST(), response() (+51 more)

### Community 27 - "next"
Cohesion: 0.14
Nodes (29): dynamic, POST(), reply(), POST(), POST(), POST(), dynamic, GET() (+21 more)

### Community 28 - "appOrigin"
Cohesion: 0.12
Nodes (37): dynamic, GET(), fail(), handoff(), dynamic, GET(), signInInstead(), dynamic (+29 more)

### Community 29 - "integration"
Cohesion: 0.05
Nodes (43): name, runs-on, steps, name, runs-on, steps, concurrency, cancel-in-progress (+35 more)

### Community 30 - "deploy.cjs"
Cohesion: 0.13
Nodes (20): assembleRuntime(), buildConfig, buildEnvironment(), copyFile(), copyMigrations(), copyTree(), { createHash }, { execFileSync } (+12 more)

### Community 31 - "apiOrigin"
Cohesion: 0.07
Nodes (54): apiOrigin(), InvitationInput, origin(), PlanOffer, rawOrigin, request(), saveToken(), User (+46 more)

### Community 32 - "discussion/route.ts"
Cohesion: 0.30
Nodes (14): allowed(), context(), DiscussionError, dynamic, GET(), headers, missing(), POST() (+6 more)

### Community 33 - "ref_node_fs"
Cohesion: 0.12
Nodes (10): client, connectionString, outDir, client, connectionString, invitations, client, connectionString (+2 more)

### Community 34 - "ImmersiveScene.tsx"
Cohesion: 0.14
Nodes (29): Entry, Celestial(), Crystal(), facets, Garden(), point(), xy(), ImmersivePlayer() (+21 more)

### Community 35 - "SeatingPlan.tsx"
Cohesion: 0.10
Nodes (37): Action(), autoPlace(), capacity(), chairPoint(), clamp(), confirmed(), Guest, initials() (+29 more)

### Community 36 - "Editor.tsx"
Cohesion: 0.06
Nodes (34): ClaimDraftAction(), CustomDetails(), GuestDetailsFields(), BACKDROPS, ColorInput(), Editor(), addLayer(), duplicateLayer() (+26 more)

### Community 37 - "bayadgate.ts"
Cohesion: 0.18
Nodes (16): dynamic, POST(), readForm(), reply(), dynamic, headers, POST(), bayadGateMinorUnits() (+8 more)

### Community 38 - "store.ts"
Cohesion: 0.09
Nodes (38): CheckInApprovalError, dynamic, POST(), DELETE(), dynamic, ownerOnly(), POST(), dynamic (+30 more)

### Community 39 - "camera.js"
Cohesion: 0.13
Nodes (38): app, bindPhotoViewer(), bindRevealCountdown(), clearStagedPhoto(), confirmInApp(), dateText(), dateTimeText(), escape() (+30 more)

### Community 40 - "db-local-up.mjs"
Cohesion: 0.17
Nodes (7): BIN, child, DATA, LOG, pgCtl, PORT, ROOT

### Community 41 - "AppGuestManager.tsx"
Cohesion: 0.11
Nodes (24): shareGuestLink(), AppGuestManager(), addGuest(), changeGuests(), patchGuest(), removeGuest(), saveGuest(), shareGuestLink() (+16 more)

### Community 42 - "Invitation"
Cohesion: 0.16
Nodes (19): BarcodeDetectorCtor, BarcodeDetectorLike, CheckInPanel(), exportAttendance(), submit(), tick(), DetectedBarcode, guestStatusLabel() (+11 more)

### Community 43 - "checkout-intents.ts"
Cohesion: 0.16
Nodes (21): CheckoutBinding, fetchOrderForCheckout(), PaidCheckout, BayadGatePaidCheckout, findCheckoutIntent(), matchesPayment(), releaseCheckoutIntent(), reserveCheckoutIntent() (+13 more)

### Community 44 - "CreateInvitationWorkspace.tsx"
Cohesion: 0.14
Nodes (15): AppCreatePage(), dynamic, CreateInvitationWorkspace(), start(), DesignChoice, FORM_LABELS, GalleryDesign, MOTION_LABELS (+7 more)

### Community 45 - "guest-management-handlers.ts"
Cohesion: 0.06
Nodes (57): Context, DELETE(), dynamic, PATCH(), POST(), Body, dynamic, POST() (+49 more)

### Community 46 - "auth.ts"
Cohesion: 0.06
Nodes (49): dynamic, CheckInError, dynamic, headers, POST(), Context, dynamic, GET() (+41 more)

### Community 47 - "rateGate"
Cohesion: 0.07
Nodes (54): dynamic, POST(), finish(), reply(), dynamic, fields, headers, parseSuggestion() (+46 more)

### Community 48 - "Invitation"
Cohesion: 0.19
Nodes (7): DraftVisibilityControl(), Visibility, EventVisibilityToggle(), Visibility, Invitation, mocks, post()

### Community 49 - "app/EventPageEditor.tsx"
Cohesion: 0.12
Nodes (24): SECTION_GROUPS, Selection, BODY_FONTS, EVENT_PAGE_BODY_FONT_OPTIONS, EVENT_PAGE_FONT_OPTIONS, EVENT_PAGE_LAYOUT_OPTIONS, EventPageBodyFont, EventPageFont (+16 more)

### Community 50 - "QuickInvitationSetup.tsx"
Cohesion: 0.13
Nodes (14): QuickInvitationSetup(), setDateTime(), toLocalInput(), EditorSaveFeedback(), labels, useInvitationEditor(), createEditorSaveQueue(), cancelScheduled() (+6 more)

### Community 51 - "account/page.tsx"
Cohesion: 0.14
Nodes (24): AppAccountPage(), dynamic, metadata, AccountConfirmations(), confirmAction(), AccountIdentity(), changeEmail(), changePassword() (+16 more)

### Community 52 - "AppCardEditor"
Cohesion: 0.09
Nodes (18): AppCardEditor(), applySnapshot(), jumpTo(), pickImage(), pickRegistryImage(), redo(), seatPortrait(), setInk() (+10 more)

### Community 53 - "ref_pg"
Cohesion: 0.09
Nodes (16): connectionString, dir, files, neon, client, connectionString, [email, plan], KEYS (+8 more)

### Community 54 - "event-page-requests.ts"
Cohesion: 0.17
Nodes (21): Context, dynamic, failure(), GET(), json(), PATCH(), POST(), readBody() (+13 more)

### Community 55 - "StationeryPreview.tsx"
Cohesion: 0.03
Nodes (99): ApiError, BackdropStyle, call(), CardOptions, CardStyle, Design, designerApi, DesignOptions (+91 more)

### Community 56 - "LookupResult.tsx"
Cohesion: 0.17
Nodes (16): AccountLookup(), initialState, AdminLookupState, lookupAdminAccountAction(), AccountDetails(), LookupResult(), messages, number (+8 more)

### Community 57 - "polar-checkout.ts"
Cohesion: 0.15
Nodes (18): terminalPolarIntent(), apiBase(), boundCheckout(), PaidPlan, polarFetch(), verifyCatalog(), attachCheckoutId(), Buyer (+10 more)

### Community 58 - "server.mjs"
Cohesion: 0.07
Nodes (71): dynamic, POST(), readBody(), runtime, acceptCameraContentRules(), assignedPort, cameraContentRules(), cameraPort (+63 more)

### Community 59 - "stationery-bridge.tsx"
Cohesion: 0.11
Nodes (32): Asset, CatalogItem, choice(), cleanLayer(), color(), font(), Gallery(), makeScene() (+24 more)

### Community 60 - "vitest"
Cohesion: 0.08
Nodes (18): dynamic, expiry(), GET(), reportingAddress(), responseHeaders, metadata, SITE_IMAGE, viewport (+10 more)

### Community 61 - "EventPageEditor"
Cohesion: 0.14
Nodes (21): EventPageEditor(), change(), edit(), editFromPreview(), fieldError(), fieldProps(), focusEditor(), moveSection() (+13 more)

### Community 62 - "package.json"
Cohesion: 0.12
Nodes (23): dependencies, @aws-sdk/client-s3@^3.1168.0, jsqr@^1.4.0, @neondatabase/serverless@^1.2.2, next@^15.0.0, pg@^8.23.1, qrcode@^1.5.4, react@^19.0.0 (+15 more)

### Community 63 - "scripts"
Cohesion: 0.08
Nodes (25): scripts, build, check, db:export, db:import, db:import-users, db:local:start, db:local:stop (+17 more)

### Community 64 - "health/route.ts"
Cohesion: 0.17
Nodes (11): classifyFailure(), DbFailureReason, dynamic, GET(), NETWORK_REASONS, POSTGRES_REASONS, probeDatabase(), ProbeTimeoutError (+3 more)

### Community 65 - "mobile/invitations/[id]/guests/route.ts"
Cohesion: 0.32
Nodes (11): authorize(), Context, DELETE(), dynamic, failure(), GET(), headers, mutate() (+3 more)

### Community 66 - "event-page-themes.ts"
Cohesion: 0.07
Nodes (28): formatDate(), NearbyEvents(), loadMore(), searchCity(), showAll(), PublicEvent, PublicEventPage, requestPublicEvents() (+20 more)

### Community 67 - "admin-mfa-access.test.ts"
Cohesion: 0.14
Nodes (17): dynamic, POST(), ADMIN_COOKIE, grantDigest(), revokeCurrentAdminGrant(), validGrantToken(), { revokeCurrentAdminGrant }, createFixture() (+9 more)

### Community 68 - "GuestDiscussion.tsx"
Cohesion: 0.11
Nodes (21): BlockedAccounts(), update(), Data, DiscussionAccess, GuestDiscussion(), action(), renderPost(), submit() (+13 more)

### Community 69 - "EventPageView.tsx"
Cohesion: 0.18
Nodes (19): ActionIcon(), countdown(), EMPTY_SECTION_HINTS, EventPageView(), content(), FactIcon(), hasSafeLink(), SECTION_LABELS (+11 more)

### Community 70 - "parseEventPage"
Cohesion: 0.33
Nodes (5): Action, AutoSaveStatus, History, same(), useEventPageDraft()

### Community 71 - "expo"
Cohesion: 0.09
Nodes (21): backgroundColor, foregroundImage, adaptiveIcon, blockedPermissions, package, predictiveBackGestureEnabled, expo, android (+13 more)

### Community 72 - "email.ts"
Cohesion: 0.08
Nodes (31): dynamic, POST(), dynamic, headers, POST(), readSignup(), runtime, DevelopmentInboxPage() (+23 more)

### Community 73 - "EventPageExtrasEditor.tsx"
Cohesion: 0.12
Nodes (16): EventPageExperienceEditor(), safeZone(), Update, validDirectionsUrl(), ZonedField(), Update, EventPageConfig, EventPageSection (+8 more)

### Community 74 - "co-hosts.test.ts"
Cohesion: 0.09
Nodes (41): dynamic, POST(), POST(), retryCoHost(), access(), Context, DELETE(), dynamic (+33 more)

### Community 75 - "google-id-token.test.ts"
Cohesion: 0.24
Nodes (8): verifyGoogleIdToken(), Claims, encode(), idToken(), jwks, { n, e }, { privateKey, publicKey }, verify()

### Community 76 - "mobile-design-settings.ts"
Cohesion: 0.22
Nodes (21): applyMobileDesignSettings(), boolean(), choice(), color(), fail(), font(), InvalidMobileDesignSettings, keys() (+13 more)

### Community 77 - "adminAccess"
Cohesion: 0.18
Nodes (11): reviewReport(), dynamic, metadata, ModerationPage(), Report, AdminMfaForm(), AdminUnlockPage(), dynamic (+3 more)

### Community 78 - "ref_node_crypto"
Cohesion: 0.14
Nodes (26): failure(), GET(), json(), mutate(), readBody(), visibleMoments(), cameraOrigin(), cameraServiceOrigin() (+18 more)

### Community 79 - "sweep-images.ts"
Cohesion: 0.23
Nodes (13): authorised(), dynamic, POST(), runtime, listImageUrls(), pruneJobRuns(), recordSweepRun(), retentionDays() (+5 more)

### Community 80 - "devDependencies"
Cohesion: 0.10
Nodes (20): devDependencies, eslint@^9.39.5, eslint-config-next@^15.5.29, @types/node@^22.0.0, @types/pg@^8.23.1, @types/qrcode@^1.5.6, @types/react@^19.0.0, @types/react-dom@^19.0.0 (+12 more)

### Community 81 - "mutateInvitation"
Cohesion: 0.07
Nodes (58): dynamic, GET(), DELETE(), dynamic, managed(), POST(), PUT(), AUDIENCES (+50 more)

### Community 82 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 83 - "HostMessages.tsx"
Cohesion: 0.15
Nodes (11): Audience, Blast, choices, dateLabel(), HostMessages(), confirm(), send(), Props (+3 more)

### Community 84 - "camera-service/package.json"
Cohesion: 0.14
Nodes (17): dependencies, @aws-sdk/client-s3@^3.1168.0, @neondatabase/serverless@^1.2.2, pg@^8.23.1, qrcode@^1.5.4, ws@^8.23.1, @aws-sdk/client-s3, @neondatabase/serverless (+9 more)

### Community 85 - "unlock/route.ts"
Cohesion: 0.21
Nodes (12): connectionErrorCodes, dynamic, noStore, POST(), readCode(), reply(), runtime, unlockErrorKind() (+4 more)

### Community 86 - "retry/route.ts"
Cohesion: 0.08
Nodes (34): dynamic, Refusal, retryGuests(), sendingOff, dynamic, POST(), dynamic, GET() (+26 more)

### Community 87 - "co-hosts.test.ts"
Cohesion: 0.08
Nodes (34): POST(), dynamic, POST(), dynamic, POST(), dynamic, POST(), dynamic (+26 more)

### Community 88 - "GatherlyIcon"
Cohesion: 0.06
Nodes (49): AppError(), InvitationNotFound(), AppLayout(), dynamic, metadata, AppNotFound(), dynamic, metadata (+41 more)

### Community 89 - "storage.ts"
Cohesion: 0.11
Nodes (34): dynamic, GET(), missing(), dynamic, headers, missing(), runtime, dynamic (+26 more)

### Community 90 - "event-page-editor-auth.ts"
Cohesion: 0.25
Nodes (12): dynamic, GET(), headers, EDITOR_COOKIE, EDITOR_SESSION_SECONDS, editorCookieOptions(), editorUserForPage(), editorUserFromRequest() (+4 more)

### Community 91 - "EdgeSwipeBack"
Cohesion: 0.38
Nodes (4): EdgeSwipeBack(), cancel(), end(), returnHome()

### Community 92 - "event-pages/[id]/route.ts"
Cohesion: 0.18
Nodes (12): dynamic, GET(), Item, safeUrl(), Section, EventPageGuestPreview(), EventPageContext, invitedEventPageConfig() (+4 more)

### Community 93 - "SetupGuideVisual.tsx"
Cohesion: 0.33
Nodes (12): Editor(), EventPage(), Focus(), Gallery(), Guests(), Label(), labels, Lines() (+4 more)

### Community 94 - "db-shrink-images.mjs"
Cohesion: 0.19
Nodes (8): client, connectionString, dryRun, encodeJpeg(), QUALITIES, resized(), shrink(), SLOTS

### Community 95 - "scripts/package.json"
Cohesion: 0.20
Nodes (11): dependencies, playwright-core@1.63.0, sharp@0.35.5, description, engines, node, name, private (+3 more)

### Community 96 - "InvitationCard.tsx"
Cohesion: 0.09
Nodes (21): between(), CardDrift(), COUNTS, DRIFTS, falling(), fraction(), glint(), mote() (+13 more)

### Community 97 - "HostDashboard"
Cohesion: 0.19
Nodes (16): guestStatusLabel(), HostDashboard(), addGuest(), addGuestList(), call(), copy(), copyNumbers(), exportCsv() (+8 more)

### Community 98 - "web-frames.mjs"
Cohesion: 0.16
Nodes (21): CHROMES, contactSheet(), escapeXml(), fail(), HERE, launchChrome(), need(), parseArgs() (+13 more)

### Community 99 - "return/page.tsx"
Cohesion: 0.47
Nodes (3): GoogleReturn(), GoogleReturnPage(), metadata

### Community 101 - "InformationPage.tsx"
Cohesion: 0.26
Nodes (7): metadata, PrivacyPage(), metadata, SupportPage(), metadata, TermsPage(), InformationPage()

### Community 102 - "sheet.mjs"
Cohesion: 0.20
Nodes (9): a, dir, duration, files, filters, fps, start, step (+1 more)

### Community 104 - "host-notifications.ts"
Cohesion: 0.29
Nodes (11): allowedWebWrite(), dynamic, GET(), notificationUser(), PATCH(), respond(), accessArgs(), hostNotifications() (+3 more)

### Community 105 - "admin-data.ts"
Cohesion: 0.11
Nodes (25): AccountRows(), openAccount(), adminAccountDetailsAction(), AccountDirectory(), AdminPage(), Config(), Count(), dynamic (+17 more)

### Community 106 - "dispatchHostPush"
Cohesion: 0.31
Nodes (7): dynamic, POST(), runtime, checkReceipts(), dispatchHostPush(), Job, pushHeaders()

### Community 108 - "ref_node_path"
Cohesion: 0.40
Nodes (7): deleteLocalObject(), getLocalObject(), listLocalObjects(), visit(), LocalObjectInfo, objectPath(), putLocalObject()

### Community 110 - "edges.mjs"
Cohesion: 0.28
Nodes (7): a, clampPx(), fmt(), measure(), merge, min, scale

### Community 111 - "delete/page.tsx"
Cohesion: 0.31
Nodes (4): DeleteConfirmation(), DeleteAccountPage(), metadata, DeleteRequest()

### Community 112 - "SetupGuide.tsx"
Cohesion: 0.08
Nodes (26): AccountSecurity(), Action, s, SecuritySettings, AccountSettings(), zones(), api, Invitation (+18 more)

### Community 113 - "scheduler.mjs"
Cohesion: 0.33
Nodes (4): base, graceHours, minutes, secret

### Community 114 - "charles-design-principles/evals/outcome-review/case.yaml"
Cohesion: 0.40
Nodes (4): context, add_dirs, name, schema_version

### Community 115 - "charles-polish/evals/outcome-review/case.yaml"
Cohesion: 0.40
Nodes (4): context, add_dirs, name, schema_version

### Community 116 - "outcome-audit/case.yaml"
Cohesion: 0.40
Nodes (4): context, add_dirs, name, schema_version

### Community 117 - "outcome-theme/case.yaml"
Cohesion: 0.40
Nodes (4): context, add_dirs, name, schema_version

### Community 118 - "outcome-editor-review/case.yaml"
Cohesion: 0.40
Nodes (4): context, add_dirs, name, schema_version

### Community 119 - "eslint.config.mjs"
Cohesion: 0.40
Nodes (4): compat, config, @eslint/eslintrc@^3.3.7, @eslint/eslintrc

### Community 120 - "GuestManager"
Cohesion: 0.31
Nodes (6): GuestManager(), checkIn(), confirmRemove(), report(), save(), statusLabel()

### Community 121 - "mobile/tsconfig.json"
Cohesion: 0.40
Nodes (4): compilerOptions, strict, extends, expo/tsconfig.base

### Community 122 - "PublishingSettings"
Cohesion: 0.31
Nodes (7): Button(), PublishingSettings(), confirmPublish(), confirmUnpublish(), reload(), submit(), request()

### Community 124 - "device/route.ts"
Cohesion: 0.52
Nodes (5): DELETE(), dynamic, POST(), respond(), update()

### Community 125 - "db-use.mjs"
Cohesion: 0.20
Nodes (5): activeIndex, lines, neonIndex, next, updated

### Community 126 - "guest-merge.ts"
Cohesion: 0.83
Nodes (3): both(), mergeGuests(), replyRow()

### Community 127 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, android, ios, lint, start

### Community 130 - "browser-security-headers.test.ts"
Cohesion: 0.33
Nodes (3): nextConfig, reportOnlyCsp, Rules

## Knowledge Gaps
- **5 isolated node(s):** `RFC-5545`, `expo/tsconfig.base`, `RFC-4226`, `RFC-6238`, `RFC-6238`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1309 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **25 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `next` to `GuideSteps.tsx`, `useCopy`, `next`, `app/app/page.tsx`, `auth-destination.ts`, `seating.ts`, `app/page.tsx`, `getPool`, `host/layout.tsx`, `admin-access.ts`, `BrandMark`, `defaults.ts`, `app/share-image/route.tsx`, `bayadgate-checkout.ts`, `billing.ts`, `Guest`, `google-play.ts`, `mobileUserFromRequest`, `mobileUserFromRequest`, `next`, `appOrigin`, `discussion/route.ts`, `Editor.tsx`, `bayadgate.ts`, `store.ts`, `AppGuestManager.tsx`, `Invitation`, `checkout-intents.ts`, `CreateInvitationWorkspace.tsx`, `guest-management-handlers.ts`, `auth.ts`, `rateGate`, `Invitation`, `account/page.tsx`, `event-page-requests.ts`, `polar-checkout.ts`, `server.mjs`, `vitest`, `package.json`, `health/route.ts`, `mobile/invitations/[id]/guests/route.ts`, `admin-mfa-access.test.ts`, `email.ts`, `co-hosts.test.ts`, `adminAccess`, `sweep-images.ts`, `mutateInvitation`, `unlock/route.ts`, `retry/route.ts`, `co-hosts.test.ts`, `GatherlyIcon`, `storage.ts`, `event-page-editor-auth.ts`, `event-pages/[id]/route.ts`, `return/page.tsx`, `InformationPage.tsx`, `host-notifications.ts`, `admin-data.ts`, `dispatchHostPush`, `delete/page.tsx`, `device/route.ts`?**
  _High betweenness centrality (0.172) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `getInvitation()` (e.g. with `invitation-cache.ts` and `private-visibility-images.test.ts`) actually correct?**
  _`getInvitation()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `RFC-5545`, `expo/tsconfig.base`, `RFC-4226` to the rest of the system?**
  _5 weakly-connected nodes found - possible missing edges._
- **Should `GuideSteps.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.05217391304347826 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `vitest` to `GuideSteps.tsx`, `next`, `browser-security-headers.test.ts`, `useCopy`, `app/app/page.tsx`, `auth-destination.ts`, `app/page.tsx`, `getPool`, `admin-access.ts`, `defaults.ts`, `billing.ts`, `Guest`, `mobileUserFromRequest`, `deploy.cjs`, `ref_node_fs`, `AppGuestManager.tsx`, `Invitation`, `checkout-intents.ts`, `CreateInvitationWorkspace.tsx`, `guest-management-handlers.ts`, `auth.ts`, `Invitation`, `QuickInvitationSetup.tsx`, `account/page.tsx`, `AppCardEditor`, `LookupResult.tsx`, `polar-checkout.ts`, `package.json`, `health/route.ts`, `admin-mfa-access.test.ts`, `email.ts`, `co-hosts.test.ts`, `google-id-token.test.ts`, `ref_node_crypto`, `devDependencies`, `mutateInvitation`, `unlock/route.ts`, `co-hosts.test.ts`, `GatherlyIcon`, `admin-data.ts`, `ref_node_path`?**
  _High betweenness centrality (0.065) - this node is a cross-community bridge._
- **Should `next` be split into smaller, more focused modules?**
  _Cohesion score 0.060041407867494824 - nodes in this community are weakly interconnected._
- **Why does `getPool()` connect `getPool` to `next`, `app/app/page.tsx`, `app/page.tsx`, `admin-access.ts`, `bayadgate-checkout.ts`, `google-play.ts`, `mobileUserFromRequest`, `mobileUserFromRequest`, `next`, `appOrigin`, `discussion/route.ts`, `bayadgate.ts`, `store.ts`, `checkout-intents.ts`, `guest-management-handlers.ts`, `auth.ts`, `rateGate`, `event-page-requests.ts`, `polar-checkout.ts`, `health/route.ts`, `admin-mfa-access.test.ts`, `email.ts`, `co-hosts.test.ts`, `adminAccess`, `ref_node_crypto`, `sweep-images.ts`, `mutateInvitation`, `retry/route.ts`, `co-hosts.test.ts`, `storage.ts`, `host-notifications.ts`, `admin-data.ts`, `dispatchHostPush`, `device/route.ts`?**
  _High betweenness centrality (0.025) - this node is a cross-community bridge._