# Gatherly Codex agents

This project defines native Codex custom agent roles in `.codex/config.toml` and `.codex/agents/`. The setup adapts the planning, design review, implementation, and QA stages from the linked workshop to Gatherly's Next.js app and separate Moments camera service.

## Example task prompt

> Use `project_planner` to map this feature and assign non-overlapping file ownership. Have `ux_reviewer` inspect the mobile flow, then have `frontend_developer` implement the agreed UI scope. Integrate the result and ask `quality_reviewer` for a read-only review.

For backend work, substitute `backend_reviewer` and `backend_developer`. Keep the coordinator responsible for shared contracts, integration, and the final report. Agents share this working tree, so avoid parallel edits to the same files.

## Notes

- Open this repository as a trusted Codex project and start a new session after changing agent configuration.
- The workshop's `codex mcp-server` bridge was removed from Codex. This repository uses Codex's current native custom-agent configuration instead.
- The workshop's Python Agents SDK demo is a separate OpenAI API application. It is not needed to run Gatherly and would require its own API credentials and runtime.
