---
type: Brief
title: Brief
description: The boundary law stays the one authority; its write mode generates each package's Oxlint restriction from the law's own table, the law refuses a stale one, and a forbidden named import is underlined in the editor as it is typed.
---

# Brief

Signed. Benjamin said [it matches](decisions/2026-12-05-the-architectural-boundaries-brief-matches.md) on 2026-12-05. It is written from his [answer](decisions/2026-12-05-editor-feedback-for-boundaries.md) of
2026-12-05 and the three research reports.

## Problem

A forbidden dependency between workspaces is found only by `laws boundaries`. It reads every source file of every
workspace and takes 73 s in CI's root laws job and 50 to 65 s on a workstation
([report 03](research/03-generated-override.md)). An author who imports another context's domain learns of it a
minute or more after the push, or after a local run few people start. Oxlint's native `no-restricted-imports`
underlines such an import in the editor within a fifth of a second. Written by hand, though, it drifts from the law:
it passed a renamed package and a new context, and kept flagging a test dependency after it moved to production
([report 02](research/02-boundary-checks.md)).

## Appetite

Small: one goal of four steps, built by one agent in two or three days. The law's table, Oxlint and the language
server already exist; nothing here adds a dependency.

## Sketch

- **One table, two readers.** The law's `allowed` table stays the only place that says which workspace may use which.
  A pure function of the law turns the workspaces and that table into each workspace's forbidden names: each name and
  its `name/*` subpaths, with one message that names the law.
- **A write mode.** `bun run beep laws boundaries --write` writes that group into a generated
  `.oxlintrc.boundaries.json` in each linted workspace. The workspace's `.oxlintrc.json` extends it last; where a
  workspace has no config, the write mode makes one that only extends it. A generated file keeps the default rules:
  in the catalog domain its lint still found the same 10 warnings.
- **The union, not a replacement.** A later `extends` replaces the rule's options. The generated file therefore
  holds the patterns the workspace already inherits (the atoms profile in eight workspaces, its own in `review` and
  `form`) as well as the boundary group. Otherwise it switches off a law of goals/atoms; the trial in report 03
  showed exactly that.
- **The law refuses a stale file.** Without `--write`, `laws boundaries` compares each generated file with what it
  would write now, and names the file and the command to run. A rename, a new context or a change to `allowed`
  therefore fails the check until the files are written again, so CI never runs on a stale override.
- **What reaches whom.** The editor shows a forbidden named import through Oxlint's language server, which watches
  `**/.oxlintrc.json`, within about 175 ms of a written file. CI gets the same line from each package's existing lint
  task, at no time that could be measured (70 ms for the catalog domain's 377 files), and the whole verdict from the
  law as today. In CI a named violation is reported twice, by lint and by the law; Benjamin's answer accepts that.
- **A trigger after a manifest edit.** Something runs the write mode after a manifest changes, so the editor is not
  stale between the edit and the next check. Benjamin
  [chose](decisions/2026-12-05-what-regenerates-the-boundary-overrides.md) both: `bun install` ends by writing, and the
  pre-commit hook writes when a `package.json` is staged.

## Rabbit holes

- **Relative paths.** Folder globs on the raw specifier flagged a path that reaches no other package and a local
  `./Review/host/` folder. Stay with named imports; a relative path stays the law's alone.
- **Resolving exports in Oxlint.** A wildcard export that names a port, the file kinds of the registry and the
  tables' exception need the manifest's `exports`. Do not encode them as patterns; the law resolves them.
- **Test and production scopes.** The context table has no notion of a test, so one group covers `src` and `test`.
  Dependency declarations, which do tell tests apart, stay with the law. A handwritten pattern for them raised a
  false alarm in report 02.
- **Vendored workspaces.** `config-sync` turns on lint for a workspace with `vendor.json` as soon as it has an
  `.oxlintrc.json`. The write mode leaves a vendored workspace without a config alone.

## No-gos

- No second description of the boundaries: nothing hand-written, nothing in a root config, nothing a person edits.
- No new dependency, Fallow zones included: the [Fallow log](../fallow/DECISIONS.md) keeps its boundary rules off,
  and this brief does not change that.
- The law keeps every finding it has; nothing moves out of it into lint.

## Map

One goal, [architectural-boundaries](../../goals/architectural-boundaries/SPEC.md).

| Part | Where | Code |
| --- | --- | --- |
| The forbidden names of a workspace, from `allowed` and the workspaces' kinds | the law | `allowed` and `kindOf` in `packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts` |
| The write mode and the union with inherited patterns | the law's command | `boundariesCommand` in `Laws.command.ts`; NET-NEW write mode |
| The generated files and the `extends` line | each linted workspace | NET-NEW `.oxlintrc.boundaries.json`; the existing configs, and `CreatePackage.data.ts` for new packages |
| The staleness check | the law | NET-NEW, in `boundaries` |
| The trigger after a manifest edit | `bun install` and the pre-commit hook | the root's `prepare` line and `lefthook.yml`; NET-NEW job |

**The first slice** is the forbidden-names function and the write mode on two workspaces: the catalog domain, which
has no config, and the catalog web, which extends the atoms profile. It is proved by report 03's probe lines in the
law's tests and by the atoms restriction still flagging.

**Later, when the first slice is merged:** every linted workspace, the staleness check, then the trigger. **Later, when someone asks:** the law's first sentence for a forbidden import that is also
undeclared says "does not declare", which invites the author to declare it (report 03). Naming the forbidden edge
first is a small change to the law and is not part of this goal.
