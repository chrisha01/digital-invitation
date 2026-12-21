# Gatherly mobile store compliance review

Reviewed 21 December 2026. Scope covers the Expo source and associated web APIs. No signed release binaries or store consoles were available for inspection. Submission readiness remains unverified.

## Priority findings

| Priority | Area | Finding and next action |
| --- | --- | --- |
| High | Apple 4.8, login | `mobile/App.tsx`, `mobile/src/SignUp.tsx` and `mobile/src/GoogleSignIn.tsx` expose Google sign-in. No equivalent Apple sign-in implementation was found. Add Sign in with Apple and server-side verification, or establish a documented applicable exception before submission. |
| High | Apple 3.1.1 and 3.1.3(b), digital plans | `mobile/src/PlanOfferSheet.tsx` shows upgrades unavailable on iOS. Existing web entitlements alone do not establish compliance with the multiplatform purchase rule. Implement StoreKit purchases and restoration for eligible digital plans, or confirm an applicable exception and document the review strategy. |
| High | Privacy, Apple 5.1.2 | `mobile/src/EventAssist.tsx` discloses Google Gemini before generation, but `app/privacy/page.tsx` does not identify AI processing. Review data transmitted and update the privacy policy, explicit consent flow and store disclosures before release. Avoid sending unnecessary personal information. |
| Medium | Android billing | `mobile/src/usePlayBilling.ts` and `mobile/src/PlayBillingProvider.tsx` implement Play Billing. Verify actual products, purchase verification, restoration and refunds using a signed Play test build and configured Play Console products. |
| Medium | User content | Reporting and blocking controls exist in `mobile/src/ModerationActions.tsx` and are used by Moments and public Event Pages. Verify coverage for all user-generated surfaces, moderation response procedures and admin access in a release environment. |
| Medium | Account deletion | `mobile/src/AccountSecurity.tsx` requests a confirmation email and a web deletion path exists. Verify the full email-confirmation and deletion flow, retention disclosures and the publicly accessible Google Play deletion URL. |
| Medium | Release disclosures | Inspect generated iOS privacy manifests, permission strings and Android merged permissions in signed builds. Complete Apple privacy labels and Play Data safety, content rating, review access and listing checks against actual runtime behavior. |

## Scanner and verification

The installed guard scanned the mobile source using rule pack 2.5.7. It found no generated native projects and therefore cannot validate native binaries. Its placeholder warning refers to a sample email input. Its web session-storage warning refers to a temporary boolean handoff flag in `mobile/src/GuestCreation.tsx`, rather than a stored credential. Recheck native and WebView behavior in a signed build.

Mobile typecheck passed. Mobile lint reported one existing `react-hooks/set-state-in-effect` error at `mobile/src/GuestQuickSetup.tsx:52`. No automated tests were run.

## Release checklist

- Resolve the high-priority findings and confirm intended storefronts.
- Verify login, purchases and restore, deletion, reporting and blocking on real release builds.
- Supply reviewer access, accurate screenshots, support and privacy URLs, and complete console questionnaires.
- Confirm SDK privacy declarations and permissions against the final binaries.

## References

- [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [Google Play payments policy](https://support.google.com/googleplay/android-developer/answer/10281818)
- [Google Play account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111)
- [Google Play Data safety guidance](https://support.google.com/googleplay/android-developer/answer/10787469)

The project-local skill is in `.agents/skills/app-store-compliance/` and its upstream playbook is in `tools/app-store-compliance/` at revision `ad37ccf`. The upstream OpenRoots Agent License 2.3 has usage and AI-training terms. Review `tools/app-store-compliance/LICENSE` before redistribution or use outside its terms.
