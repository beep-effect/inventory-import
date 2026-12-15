---
type: Decision
title: "`beep create-package`, round one: one package a run, this repository's shell"
date: 2026-11-29
state: answered
superseded_by:
  - "explorations/readme-standards/decisions/2026-12-15-new-package#Only the exclusion of README.md from the generated shell"
---

I asked for a `create-package` command like beep-effect's. The agent read both repositories first and found that
beep-effect has two generators: `create-package` (one flat package: library, tool or app, with a family and a kind)
and `architecture create context` (the contract, model and host packages of a context, which reuses `create-package`'s
registration). This repository has both shapes. Four questions. I chose; the agent recommended the same each time.

- What does the command make? Options: "One package, any family (Recommended)"; "Both now"; "Contexts only". Answer:
  one package a run, chosen by its family (a context's layer, drivers, foundation with its kind, tooling and the
  rest). A context is built by running it once a layer, so `usage` with two layers stays natural. A whole-context
  generator may come later on the same registration code, as beep-effect's did.
- Which shell does it emit? Options: "This repo's shell (Recommended)"; "beep-effect's shell"; "This repo's shell plus
  README". Answer: what packages here already have, and nothing else: `LICENSE`, `package.json`, `tsconfig.json`,
  `tsconfig.test.json`, `vitest.config.ts`, `src/` and `test/`, with the export keys of its family, the `tsrs`, oxlint
  and vitest scripts, `workspace:*` and its own `src/internal/identity.ts`. No `README.md`, `AGENTS.md`, `docgen.json`
  or `src/index.ts` barrel. The mechanism is ported, not the files; no existing package changes.
- How far does registration go? Options: "All machine-checked lists (Recommended)"; "Generate, then config-sync
  only"; "Everything, docs included". Answer: the command writes every list a check reads: the root `workspaces` glob
  when none covers the path, `.fallowrc.jsonc` `typeAware.projects`, and for a package with screens the app's
  `screenPackages` and `@source` lists; then it runs `config-sync` and the install, so `bun run check` passes right
  after. The app's dependencies, CI `--filter` lines and the tables of `docs/architecture.md` are printed as next
  steps: each is a judgement about that package.
- Where does it mount? Options: "Top-level `beep create-package` (Recommended)"; "`beep package create`"; "`beep
  architecture create package`". Answer: `bun run beep create-package`, the name and place beep-effect uses, with
  `--dry-run` printing the files and the root edits.

Reverse: remove the command from `Root.command.ts`; a package it made is an ordinary package and stays.
