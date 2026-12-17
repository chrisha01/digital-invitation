# Gatherly AI Assistant

Status: Draft proposal. No implementation approved.

## Concept

Let hosts describe an occasion in chat and receive an editable invitation draft with suggested wording, design, and event details. Ask for missing information and show a live preview. Keep the existing manual flow available.

## Proposed rollout

1. Add chat-to-draft on the create page, using existing invitation validation and design options.
2. Allow iterative wording and design suggestions.
3. Extend to Event Page drafts for eligible Suite hosts.
4. Suggest guest communications and reminders for host review.

Publishing, sending messages, and changing existing events require explicit host confirmation. Respect existing account, ownership, and plan restrictions.

## Provider and limits

Evaluate Cloudflare Workers AI first because Gatherly already uses Cloudflare. Its free allocation is shared across usage and can change. Workers AI requires separate access from R2. Gemini and Groq are alternatives to evaluate.

Proposed monthly Gatherly allowances are three assisted drafts for Note, 20 for Letter, and 100 for Suite. These are placeholders pending cost and abuse testing. Define how refinements count before launch.

## Safeguards

- Keep provider credentials server-side and send only necessary event details.
- Avoid sharing private guest lists, contact information, and sensitive content.
- Validate structured model output against existing application rules.
- Apply per-account and global limits, monitor consumption, and handle quota exhaustion gracefully.
- Keep manual creation available when AI is unavailable.
- Review provider data handling, pricing, and retention before production use.

## Open decisions

- Whether anonymous drafts may use AI and how to prevent abuse.
- Which model meets quality and privacy requirements within budget.
- Whether plan allowances and refinement limits should differ from the proposal.
