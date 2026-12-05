---
type: Exploration
title: Codemods and deterministic fixes
description: Which codemods and deterministic lint fixes to write so a refused change is repaired by a command, the ledgers empty by sweep, and the checks cost less to run.
status: active
stage: capture
next: Benjamin's first round of answers (aim, what a safe fix is, where fixes run, upgrade codemods), then the census of the laws by how each can be repaired.
---

# Codemods and deterministic fixes

Benjamin asked which codemods and deterministic lint fixes would raise the rate of development, speed up CI and
make the quality checks cheaper ([capture](CAPTURE.md)).

## Where the repository stands

A first look on 2026-12-05, counted from `docs/commands.md` and the tooling CLI. It is a count of files and command
descriptions; no law's check was read end to end yet.

- `bun run beep laws` has 98 commands. Three describe a repair of code (`sort-imports --fix`, `type-imports --fix`,
  `encoded --write`). `imports`, `identity` and `docs fix` (categories, leads, tags) repair too. The rest refuse and
  leave the repair to whoever wrote the code.
- `bun run lint:fix` chains oxlint `--fix`, the two import configs and oxfmt over the changed files. The edit hook
  (`laws format-hook`) formats the edited file and repairs nothing else.
- The laws are written three ways: ten oxlint configurations, about 26 files that parse with `oxc-parser`, and about
  15 that use `ts-morph`. Each law that parses does so in its own pass.
- 87 ledger files (the `docs-*` ones aside) hold places that still break a law. Each is a candidate for a sweep under
  [one sweep at a time](../../docs/standards/sweeps.md), which already says a codemod lands as a command first and
  the sweep is its output alone.

## Questions not yet run

- **The engine.** Whether fixes are added to each law where it is written, or laws move to one engine with fixers
  (oxlint's plugin rules, one parse for all). It waits on research: what the pinned oxlint's plugins can fix, and
  what one pass costs against 98.
- **The ranking.** Which laws to give a repair first, from a census: how often each refused in CI and in agent
  sessions, what its ledger holds, and whether its repair can be decided from syntax, from types, or only by a
  reader.

## Trail

- 2026-12-05: opened from Benjamin's request; first round of questions put to him.
