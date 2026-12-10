---
type: History
title: Steps 2 and 3 take Alchemy 2.0.0-beta.88 from npm
description: Workspaces ask for the npm release, the root overrides are gone, and the Alchemy patches are registered for that version.
---

# Steps 2 and 3 take Alchemy 2.0.0-beta.88 from npm

Every workspace that named `alchemy`, an `@alchemy.run/*` package or an `@distilled.cloud/*` package now asks for the npm release: `2.0.0-beta.88` or, for Distilled, `1.0.0-rc.23`. The root `overrides` that pointed those names at `vendor/alchemy` and `vendor/distilled` are gone. `bun install` wrote `bun.lock`. The lockfile names neither `vendor/alchemy` nor `pkg.alchemy.run`.

`@alchemy.run/ontology` is not on npm. Nothing in a workspace imports it. It left with the overrides. `@distilled.cloud/upload` is not on npm either. Nothing that remains asks for it.

The three Alchemy patches are registered as `<name>@2.0.0-beta.88`. Compared with the release's source, not by running the suite:

- `alchemy/01-cumulative-event-metrics` no longer applied. `lib/TelemetryRuntime.js` in `2.0.0-beta.88` has no `effect/Data` or `effect/http/HttpClientError` import, which the old hunk named. The release still uses the process default metric registry and the event's own start time. The patch is re-made on that file and on `src/TelemetryRuntime.ts`. Its test still describes the behaviour the release does not have.
- `alchemy/02-read-state-without-provisioning`, `alchemy/03-retain-protected-resources-in-apply-plan`, the ten `@alchemy.run/domain` patches and `alchemy-cloudflare/01-verify-retained-storage` still apply to the release. The lines they change are still the unpatched ones, so none of those fixes is already in `2.0.0-beta.88`. They stay.

`bun run beep patches check` and `bun run beep patches prove` were not run here. Hosted CI is the check.
