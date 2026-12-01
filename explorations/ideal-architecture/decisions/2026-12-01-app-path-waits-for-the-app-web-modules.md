---
type: Decision
title: "AppPath stays in the workspace until the app's web folder has modules"
date: 2026-12-01
state: answered
---

`AppPath` (`/`, `/items`, `/activity`, `/people`) is the workspace's page paths. The lazily loaded workspace and the
preload in the first chunk both read them. The block-files law refuses a schema exported from `Preload.browser.ts`
and asks for a `values/AppPath.value.ts`. The module-folders law refuses a new file in `apps/inventory/src/web`,
whose `beep.modules` is `[]`, unless it sits in a listed module. goals/ui-grammar step 13 lays out that folder.
Asked by dialog on 2026-12-01, in schema-and-unions lane m. Benjamin delegated this decision to the orchestrator
(night of 2026-12-01); the orchestrator chose the option the agent recommended.

- Question: where does the `AppPath` schema live while the preload needs it too?
- Options: keep it in `Workspace.component.tsx` as on `main` (recommended); start a `Workspace` module with
  `Workspace/values/AppPath.value.ts`; have the preload keep it unexported and export a lookup.
- Answer: keep it in `Workspace.component.tsx`, unexported, as on `main`. The preload keeps comparing the page paths
  by hand, and only its import-step half reads `ImportStep.matchOrElse`. Census line 32 of `apps/inventory` is
  `kept`, "no shared home in `src/web` until ui-grammar step 13". ui-grammar's plan notes that step 13 gives
  `AppPath` a values file and moves the preload's path half then.
