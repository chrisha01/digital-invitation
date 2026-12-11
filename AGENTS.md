# Gatherly repository guidance

## Project shape

- The main Gatherly app is a Next.js application. Its local development server uses port `3210` (`npm run dev`).
- `camera-service/` contains the separate Gatherly Moments service. Keep service-specific work scoped there unless a change explicitly spans both applications.
- Database scripts and migration workflows live in `scripts/` and `db/`. Check the existing data flow before changing persistence behavior.

## Working in this repository

- Start by tracing the existing feature and its callers; preserve established patterns unless the task calls for a broader change.
- Keep changes focused and assign distinct files or directories when parallel agents implement separate pieces. The coordinator integrates shared interfaces and resolves conflicts.
- Treat `.env*`, invitation data, and local database contents as sensitive. Never print secrets or include them in generated artifacts.
- For schema changes, inspect the migration and deployment paths before editing. Do not run destructive database operations without explicit direction.
- Do not create or run tests unless the user asks. When asked to verify, prefer the narrowest relevant existing check and report what was run.
- Before handing work back, summarize changed files, validation performed, and any unresolved concerns.

## Parallel workflow

Use custom agents from `.codex/agents/` for independent work:

1. Ask `project_planner` to map the feature, acceptance criteria, and file ownership.
2. Use `ux_reviewer` or `backend_reviewer` for independent investigation where relevant.
3. Assign implementation to `frontend_developer` or `backend_developer` with a bounded scope and named files.
4. Ask `quality_reviewer` to review the integrated diff without editing it.

Keep one coordinator responsible for integration. Do not have multiple agents edit the same files concurrently. Agents share this working tree, so parallel work is best for independent investigation or disjoint files.
