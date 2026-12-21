# Gatherly project review

Reviewed the web app, Expo app, shared services, authentication, payments and deployment paths using relevant Wondelai design, architecture, security-minded code review and release practices. Graphify was used for navigation and findings were checked in source. The review sampled high-risk flows and included a local mobile-width homepage inspection. It did not cover every line, production traffic or signed-device behavior.

## Highest priority

| Priority | Finding | Recommended action |
| --- | --- | --- |
| P1 | `lib/auth.ts` links Google identities to existing unverified email accounts while retaining the existing password. An attacker who registered the address first could retain password access after the owner signs in with Google. | Prevent automatic linking to unverified accounts. Require ownership proof and invalidate prior credentials and sessions during a safe recovery/linking flow. |
| P1 | Web and mobile signup can mark email verified when confirmation is unavailable. This depends on configuration and could permit unverified identities in production. | Fail closed in production when verification delivery or the public origin is missing. Keep any development exception explicit. |
| P1 | `camera-service/server.mjs` assigns a new guest identity through a cookie and counts uploads by that identity. Clearing cookies can reset the per-guest allowance. Uploads also hold an event row lock during object storage writes. | Add event-level quotas and rate controls at the service and edge. Reserve capacity in a short transaction, write outside the lock, and handle failures and orphan cleanup safely. |

## Next priorities

| Area | Finding and recommendation |
| --- | --- |
| Location | `next.config.mjs` sets `geolocation=()` while `components/NearbyEvents.tsx` and `components/app/EventPageEditor.tsx` request location. Allow same-origin geolocation if these user-initiated features are intended, and retain manual location entry. |
| Request limits | Several public routes parse JSON before imposing a byte limit, including sign-in and nearby discovery. Adopt a bounded reader with route-specific limits and enforce request limits at the proxy. |
| Rate limits | `lib/rate-limit.ts` keeps counters in process memory. Multiple workers and restarts do not share limits. Use a shared limiter or edge controls and verify trusted proxy configuration. |
| Mobile reliability | `mobile/src/api.ts` has no default request deadline. Add cancellation and bounded timeouts, with retries only for safe operations. Review email delivery timeout defaults in `lib/email.ts` as well. |
| Release readiness | Apple sign-in needs migration `0029_apple_sign_in.sql`, provider configuration and signed-device verification. Follow `docs/apple-sign-in-setup.md` and check migration ordering before deployment. The iOS purchase sheet currently reports purchases unavailable. Resolve the purchase strategy before offering digital upgrades on iOS. |
| Browser security | The enforced CSP in `next.config.mjs` is limited and permits inline scripts. Stage a stronger policy with reporting and verify Next.js scripts before enforcement. Confirm whether a reporting endpoint is configured at the edge. |

## Design and maintainability

- The local narrow homepage showed a clear headline and call to action. The stationery visual began below the fold. Consider bringing a compact preview higher while preserving readable text and the primary action. Validate with real device widths.
- Design gallery previews communicate variety, although the small text inside thumbnails is hard to read. Keep titles and categories outside the artwork and treat preview copy as decorative.
- The native guest creation path combines native controls with an embedded web handoff. Review back navigation, session transfer and failure recovery on real iOS and Android devices.
- `mobile/src/app/_layout.tsx` mounts `App` alongside `Slot`, and some route files return null. Clarify which layer owns navigation before expanding routes. Consolidate incrementally to protect existing flows.
- Large modules such as `lib/store.ts` and `camera-service/server.mjs` combine several responsibilities. Extract by feature while preserving transaction boundaries and authorization checks.

## Validation and scope

No application code or database records were changed during this review. No test suite or build was run, following repository guidance. Production configuration, edge protections, real conversion metrics, signed mobile builds and concurrent upload behavior remain unverified. Priorities reflect source-level risk and should be validated before release.
