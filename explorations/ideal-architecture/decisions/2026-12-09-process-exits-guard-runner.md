---
type: Decision
title: "What the process exit law does with the guard runner"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/effect-process-exits
options:
  - "List it as the one exception"
  - "Exception plus an upstream note"
  - "Move the guard onto runMain"
recommended: "List it as the one exception"
answer: "List it as the one exception"
governs:
  - packages/tooling/tool/cli/src/commands/Laws/ProcessExits.check.ts
  - packages/tooling/tool/cli/test/ProcessExits.test.ts
---

What should the process exit law do with the guard runner's `process.exit`
(`packages/tooling/tool/cli/src/commands/Guard/bin.main.ts`)?

I chose to list it as the law's one exception, with its reason written beside it. The agent recommended the same.

The guard runner supervises another program. On a stop signal, it passes the signal on to that program's process
group, then waits through a grace period before it ends. `BunRuntime.runMain` installs its own SIGINT and SIGTERM
handlers. Those handlers interrupt the main fiber the moment a signal arrives, so the guard could not hold its process
group through the grace period. The guard therefore runs through its own `Runtime.makeRunMain`. Its teardown still
maps the `Exit` to a status the Effect way, and it calls `process.exit` with that status once.

Moving the guard onto `runMain` would mean removing Effect's signal handlers by hand. That depends on how Effect
installs them, so an upgrade could break the guard without anyone noticing. The exception names exactly one place, so a
second `process.exit` in the file still fails the law.

To change this rule, record a superseding decision.
