---
type: Decision
title: "Staging deploys a passing commit of main unless a newer one passed already"
date: 2026-12-03
state: answered
---

The releases-and-deploys decision (2026-11-22) let staging deploy a commit only while it was still `main`'s head.
On 2026-12-03 `main` moved every few minutes, so every "Deploy" run found that `main` had moved on and skipped
"Deploy staging": staging stayed on 2026-12-02's commit (e5202eb9) all day, and the import could not be measured
there with that day's work. Asked by dialog with the orchestrator on 2026-12-03. I chose; the agent recommended the
same.

- Question: when does a commit of `main` that passed CI deploy staging?
- Answer: always, unless a newer commit of `main` has passed CI already. It need not still be `main`'s head.
  Staging trails `main` by about one CI run instead of stalling, and deploys stay automatic.
- Kept: staging never goes backwards. An older commit never overwrites a newer one.
- How: the guard is the command `bun run beep ci staging-turn <commit>`. It reads the head of `main`'s last passing
  push run from GitHub and asks git which of the two commits is the newer; when neither can say, the job fails and
  nothing deploys. The `deploy-staging` group still lets one deploy run at a time.
- Rejected: leaving it as it was and starting a deploy by hand on a busy day; deploying whatever `main` holds when a
  run's turn comes, which would deploy a commit CI has not checked.
- Reverse: put `ci main-head` back; the change is one command, one workflow step and their tests.
- Not verified on GitHub until a run of `main` deploys by the new guard.
