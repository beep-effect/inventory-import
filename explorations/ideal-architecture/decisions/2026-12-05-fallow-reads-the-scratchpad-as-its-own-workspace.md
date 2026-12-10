---
type: Decision
title: "Fallow reads the scratchpad as its own workspace"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Fallow-only workspace"
  - "Scratchpad is a real workspace"
  - "Allow root workspace deps"
recommended: "Fallow-only workspace"
answer: "Fallow-only workspace"
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-05-the-root-declares-what-the-scratchpad-imports"
---

I was told that my earlier answer, that the root's package.json declares every package and library an experiment
imports, breaks a rule the repository already holds: the root depends on no workspace, since a root `workspace:*`
entry puts that package's source into every turbo task's hash and the shared cache would miss on almost every change.
Nine of the scratchpad's imports are the repository's own packages.

I chose that Fallow reads `scratchpad/` as a workspace of its own (`workspaces.patterns` in `.fallowrc.jsonc`), which
bun and turbo do not, and accepts `@beep/*` and `@inventory/*` there alone (`workspaces.settings`); the agent
recommended the same. The root's package.json drops its `workspace:*` entries and still declares the libraries an
experiment imports (`catalog:` or the version the packages pin), and a package that forgets a dependency is still
named. Rejected: making the scratchpad a real workspace that declares its own imports, which reverses the 2026-11-22
rule that it is no workspace and has its own lockfile; and letting the root depend on workspaces, which costs the
turbo cache.
