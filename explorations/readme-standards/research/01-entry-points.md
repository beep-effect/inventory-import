---
type: Research
title: What a reader needs at each entry point
description: Workspace coverage at 14416cbc45, the generator decision and candidate outlines for people and agents.
---

# What a reader needs at each entry point

## What exists

At 14416cbc45, expanding the [workspace patterns](../../../package.json) to directories with a package.json and
checking for a sibling README.md gives 5 of 80 packages and 0 of 4 apps. The [root](../../../README.md) is separate.

- [Types](../../../packages/foundation/primitive/types/README.md), [utils](../../../packages/foundation/modeling/utils/README.md)
  and [schema](../../../packages/foundation/modeling/schema/README.md) explain upstream provenance and replacement.
- [Identity](../../../packages/foundation/modeling/identity/README.md) starts with a concrete use.
  [Xlsx](../../../packages/foundation/modeling/xlsx/README.md) explains what a workbook reader can trust.
  Keep these facts when normalizing headings.
- [Round one](../../ideal-architecture/decisions/2026-11-29-create-package-round-one.md) deliberately omitted README.md.
  The [file plan](../../../packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.data.ts) follows it.
  Changing that clause affects [sibling parity](../../../packages/tooling/tool/cli/test/CreatePackageParity.test.ts).
  [Generator families](../../../docs/standards/new-packages.md) exclude apps and singleton packages.
  Deriving coverage from the generator would miss them.

## Evidence and proposed outlines

[GitHub](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes)
emphasizes purpose, value, getting started, help and maintainers. At the root, lead with the import outcome and preview,
then Run it, Find your workspace, Verify a change, and Help and security. Keep the
[one-command start](../../../docs/standards/engineering.md), [sign-in guidance](../../../docs/standards/sign-in.md)
and existing product history. Link to deeper setup and contribution instructions.

[npm](https://docs.npmjs.com/about-package-readme-files/) puts installation, configuration and use at the package root.
For this workspace, lead with the manifest name and a sentence about when to choose it. Follow with Use, Boundaries,
Verify and Related docs. Show a public import for a library, an invocation for a tool, or a launch path for an app.
State the working directory. Preserve extra sections for provenance, trust assumptions or operational hazards.

[AGENTS.md](https://agents.md/) separates agent instructions from onboarding. Give both audiences the same stable
headings, commands and relative links. Link to [agent rules](../../../AGENTS.md) for operating policy.
Following [Diátaxis](https://diataxis.fr/), keep the first task visible and link to reference material and rationale.

## Tests worth trying

Start from workspace manifests so a missing file is observable. Parse Markdown so headings inside fences cannot
satisfy a rule. Test missing, duplicate, empty and placeholder sections, a mismatched name, a broken relative link
and a script absent from the declared workspace. Pair each failure with a passing fixture and a repair message.
Check generator output before and after writing it. A new empty package needs an honest example or a documented
initial state. A checker cannot establish whether the stated purpose or boundary is useful and true. Review those
with a reader trying the example. These are proposals pending decisions.
