---
type: Goal
title: "create-package"
description: A repository command, bun run beep create-package, that makes one workspace package of a chosen family in this repository's shell and registers it in every list a check reads, as beep-effect's create-package does there.
status: done
from: explorations/ideal-architecture
---

# `create-package`

Benjamin asked for it by name on 2026-11-29: "I want to create a `create-package` command just like in beep-effect."
Three rounds of decisions settled it (see Decisions). Until now a package was made by copying a sibling
([research 04](../../explorations/ideal-architecture/research/04-beep-direction.md), "checked by copying a package
directory").

## Objective

`bun run beep create-package <name> --family <family>` makes one package that passes `bun run check` at once, with no
edit by hand: its files, its place in every list a check reads, and the install.

| Family | Also takes | Name | Folder |
| --- | --- | --- | --- |
| `context` | `--layer contract\|domain\|host\|web` | `@inventory/<name>-<layer>` | `packages/<name>/<layer>` |
| `drivers` | | `@beep/<name>` | `packages/drivers/<name>` |
| `foundation` | `--kind modeling\|primitive\|testing\|typing` | `@beep/<name>` | `packages/foundation/<kind>/<name>` |
| `tooling` | | `@beep/<name>` | as its siblings under `packages/tooling` |
| `ui-system` | `--layer`, as the existing ui-system packages have it | `@inventory/<name>` | `packages/foundation/ui-system/<name>` |

`--description` fills the manifest's description. `--dry-run` prints the files and the root edits and writes nothing.

A package holds what its siblings hold and nothing else: `LICENSE`, `package.json` (the `beep` metadata, the export
keys of its family, the scripts `config-sync` derives, `workspace:*` and `catalog:`), `tsconfig.json`,
`tsconfig.test.json`, `vitest.config.ts`, `src/internal/identity.ts` and one test proving the package resolves and its
identity composes. A web package also has `components.json` and `.oxlintrc.json`; a domain package the multi-project
vitest config and its `turbo.json`.

Registration: the root `workspaces` glob when none covers the folder, `.fallowrc.jsonc` `typeAware.projects`, and for
a package with screens the app's `screenPackages` and `@source` lists; then `config-sync` (syncpack sources, root
tsconfig references, scripts) and the install. The app's dependencies, CI `--filter` lines and the tables of
`docs/architecture.md` are printed as next steps.

## Non-goals

- No whole-context generator (beep-effect's `architecture create context`), no starter Module, no sample code.
- No apps and none of the singleton families (kernel, infra, ontology, web-kit): each is refused with a sentence.
- No `README.md`, `AGENTS.md`, `docgen.json` or `src/index.ts` barrel; no existing package changes.
- No `delete-package`, no `--scope`, no `--parent-dir`, no prompt.
- No new law. No Handlebars and no new dependency.

## Constraints

- Schema first: the input (name, family, layer, kind) is one decoded schema with `LiteralKit` lists; then the file
  plan as data; then the command. `docs/standards/schema-first.md`, `effect-imports.md` and `commands-only.md` bind.
- Templates are functions in a `*.data.ts`; `package.json` is a value encoded through a schema, never text.
- All file access goes through the `Repo` service; failures are the CLI's tagged errors with a sentence a person can
  act on; a refused run writes nothing.
- The vendored kit is never edited: identity is the package's own `src/internal/identity.ts`.
- `bun run check` green at every commit.

## Acceptance

- [x] The empty shell passes the laws: one package of each family and layer, generated and checked
      (`bun run --cwd packages/tooling/tool/cli test`, the slow project). A law that refuses goes to Benjamin.
- [x] Each family's file plan and manifest keys equal an existing sibling's (catalog's four layers, `d1`, `csv`, the
      CLI's neighbour, `ui`): the fast parity test.
- [x] `bun run beep create-package pricing --family context --layer domain --dry-run` prints the files and root edits
      and `git status` stays clean.
- [x] A real run in a scratch worktree, then `bun run check`, passes with no edit by hand; the run and its output are
      in the plan (run in the goal's own worktree, then removed; PLAN.md, "The real run").
- [x] A taken name, an existing folder, a singleton family, an app, a missing or unknown `--layer` or `--kind` are
      each refused with their sentence and nothing written: tests from each planted case.
- [x] `docs/standards/` has the rule, and `CLAUDE.md` and `docs/commands.md` name the command.

## Decisions

In [the ideal-architecture decisions](../../explorations/ideal-architecture/decisions/):
[round one](../../explorations/ideal-architecture/decisions/2026-11-29-create-package-round-one.md) (one package a
run, this repository's shell, registration, the mount),
[round two](../../explorations/ideal-architecture/decisions/2026-11-29-create-package-round-two.md) (families,
contents, templates, proof),
[round three](../../explorations/ideal-architecture/decisions/2026-11-29-create-package-round-three.md) (the rule, the
goal, the surface) and
[round four](../../explorations/ideal-architecture/decisions/2026-11-29-create-package-round-four.md) (a ui-system
package's folder, a domain's proof scripts).

Opened from his request of 2026-11-29, the decisions "`beep create-package`, rounds one to three". [Opening record](../../explorations/ideal-architecture/decisions/2026-11-29-create-package-round-one.md).
