---
type: Decision
title: "The laws' turbo tasks move to the tooling package, so the root's scripts can be few"
date: 2026-12-03
state: answered
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-05-patches-installed-moves-to-the-patches-package#patches:installed among the tasks in the tooling package"
---

I asked for the root `package.json` scripts to be cut to a few names, the rest reached through `bun run beep` and its
`--help`. A census on 2026-12-03 found 113 root scripts, 75 of them there only because `turbo.json` declares each law
as a root task (`//#dual:check`) and turbo runs a root task through the root script of the same name; `config-sync
--check`, `docs:check` and `CheckPackages.test.ts` hold that pairing. Asked by dialog on 2026-12-03. I chose; the
agent recommended the same.

- Question: where do the laws live so the root list can shrink?
- Answer: "Tooling package (Recommended)". The 75 turbo tasks and their script lines move into the tooling CLI's
  package (`packages/tooling/tool/cli`). Each law keeps its own turbo cache entry, and `bun run check` runs the same
  laws. The goal's first step proves turbo caches a package task whose inputs are repository-wide; if it cannot, the
  question comes back to me.
- Rejected: `beep check` running the laws in one process without turbo (each law loses turbo's replay when nothing it
  reads changed); leaving the 75 at the root (the list stays near 90).
- Where: `turbo.json`, `packages/tooling/tool/cli/package.json` and `turbo.json`, `CheckLaws.command.ts`,
  `ConfigSync.task.ts` (the `tasks` rule), `CommandsPage.check.ts`, `CheckPackages.test.ts`, `.github/workflows/ci.yml`
  (the `laws` job names 21 root tasks), `proofs-nightly.yml` (`patches:installed`).
- Reverse: the tasks return to `//#name` in the root `turbo.json`, each with its root script.
