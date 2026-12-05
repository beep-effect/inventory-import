---
type: Goal
title: "architectural-boundaries"
description: The boundary law's write mode generates each workspace's Oxlint restriction from the law's own table, keeping what the workspace already inherits; the law refuses a stale file, and a forbidden named import is underlined in the editor as it is typed.
status: active
from: explorations/architectural-boundaries
---

# `architectural-boundaries`

Benjamin chose on 2026-12-05 to keep the law in CI and give the editor generated Oxlint overrides
([decision](../../explorations/architectural-boundaries/decisions/2026-12-05-editor-feedback-for-boundaries.md)). The
[brief](../../explorations/architectural-boundaries/BRIEF.md) is signed: he
[said it matches](../../explorations/architectural-boundaries/decisions/2026-12-05-the-architectural-boundaries-brief-matches.md)
the same day. [PLAN.md](PLAN.md) has the steps.

## Objective

1. **One table.** `allowed` in the boundary law is the only description of which workspace may use which. Every
   generated restriction is computed from it and from the workspaces' manifests.
2. **A write mode.** `bun run beep laws boundaries --write` writes each linted workspace's generated
   `.oxlintrc.boundaries.json`. The group holds each forbidden workspace's name and its `name/*` subpaths, with one
   message that names the law. The write mode makes the workspace's `.oxlintrc.json` extend that file last, and makes
   an `.oxlintrc.json` that only extends it where none exists.
3. **Nothing switched off.** The generated file holds the union of the `no-restricted-imports` patterns the workspace
   already inherits (its own config and the shared profiles it extends) and the boundary group, since a later
   `extends` replaces the rule's options
   ([report 03](../../explorations/architectural-boundaries/research/03-generated-override.md)).
4. **The law refuses a stale file.** Without `--write`, `laws boundaries` refuses a missing, changed or extra
   generated file, naming it and the command that writes it.
5. **The editor and CI.** A forbidden named import shows at its line through Oxlint's language server and in the
   workspace's own lint task. The law's verdict is unchanged.
6. **A trigger.** `bun install` ends by running the write mode, and the pre-commit hook runs it when a staged file is
   a `package.json` and adds what it wrote to the commit
   ([decision](../../explorations/architectural-boundaries/decisions/2026-12-05-what-regenerates-the-boundary-overrides.md)).

## Non-goals

- No relative-path, declaration, export or file-kind rule in Oxlint: those stay the law's, which resolves them.
- No Fallow zones and no new dependency.
- No change to what the law forbids or to its findings; the wording of its undeclared-and-forbidden sentence is
  outside this goal (report 03).

## Constraints

- A vendored workspace (one with `vendor.json`) gets no `.oxlintrc.json` it does not already have: `config-sync`
  turns on lint for it as soon as one exists.
- Oxlint 1.95.0 refuses a key it does not know in a config file, so a generated file cannot carry a comment key. It
  is named `.oxlintrc.boundaries.json`, and its message says where it comes from.
- `create-package` (`CreatePackage.data.ts`) writes a new workspace's config with the `extends` line, so a new
  package passes the staleness check once the write mode has run.
- Each workspace's lint task reads its own files, so the generated file is a turbo input with no change to
  `turbo.json`.

## Acceptance

- [ ] The forbidden-names function returns, for the law's test fixtures, exactly the declarations the law refuses,
      and leaves out the stack test's infra package for an app and the documentation model for its readers: the
      `forbiddenNames` tests in `packages/tooling/tool/cli/test/Boundaries.test.ts`.
- [ ] On a fresh `main`, `bun run beep laws boundaries --write` followed by `bun run beep laws boundaries` passes,
      and a second `--write` changes no file (`git status` is clean).
- [ ] Renaming a workspace in its manifest without writing makes `laws boundaries` name the stale files; after
      `--write` it passes.
- [ ] Report 03's probe in the catalog domain is flagged by `bun run lint` in that package on lines 1 to 4 and the
      test file, and not on the relative path or the allowed lines. In the catalog web, an import of
      `./hooks/use-debounced-callback` is still flagged beside a forbidden workspace import.
- [ ] `oxlint --lsp` publishes the forbidden import's diagnostic after a written file's change is reported, recorded
      in the step's history with the time it took.
- [ ] `bun run check` passes, and every workspace's lint finds no forbidden import in today's code.

## Decisions

- [Law in CI, generated Oxlint overrides in the editor](../../explorations/architectural-boundaries/decisions/2026-12-05-editor-feedback-for-boundaries.md)
- [What writes the overrides again after a manifest edit](../../explorations/architectural-boundaries/decisions/2026-12-05-what-regenerates-the-boundary-overrides.md)
- [The brief matches](../../explorations/architectural-boundaries/decisions/2026-12-05-the-architectural-boundaries-brief-matches.md)
