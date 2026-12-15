---
type: Goal
title: README standards for the root and every workspace
description: Generate a useful guide at creation, verify local facts and migrate every existing README in reviewed batches.
status: active
from: explorations/readme-standards
---

# README standards for the root and every workspace

## Objective

A person or agent starting at the root can run the product, find the right workspace and verify a change.
Starting in a workspace, they can tell when to use it, see a working example, understand its limits and find
the checks and deeper docs. Follow the [approved brief](../../explorations/readme-standards/BRIEF.md)
and the [inventory and research](../../explorations/readme-standards/research/01-entry-points.md).

## Non-goals

No execution of README commands by the checker, remote URL probes, general snippet compilation, prose scoring
or duplication of agent policy. Do not expand the families offered by the generator.

## Constraints

Discover members from the root workspace configuration, including apps and packages the generator cannot create.
The original count of 84 workspaces is a snapshot. Guard new workspaces immediately when the generator and
checker ship together. Limit the temporary baseline to existing violations, shrink it as batches land and remove
it before closeout. Keep the root and workspace rules distinct. Preserve existing useful information.

## Acceptance

- [ ] `bun run beep create-package --help` documents required `--description`. The generator tests under
  `bun run check` reject blank or missing descriptions before writes, compare dry-run and written files for
  every offered family, and verify the lead, real smoke test, boundaries and links in the generated guide.
- [ ] `bun run check` exercises passing and failing fixtures for the root and workspaces. Cover missing files,
  wrong names, missing, duplicate, out-of-order or empty sections, placeholder text, headings inside fences,
  broken local links, missing examples, private imports and unknown scripts. Failures identify the file and repair.
- [ ] `bun run check` proves a metadata-only package passes with its smoke test and fails with that same
  guidance after adding a public entry. Cover a public library import, CLI binary and app launched through a host.
  Prove a newly discovered workspace cannot inherit a baseline exemption.
- [ ] Review the rendered root README on GitHub for the outcome, preview, four ordered tasks and preserved
  history, sign-in, telemetry, architecture and security guidance. Follow the workspace navigation to real guides.
- [ ] Review each batch in the rendered Markdown diff for accurate purpose, usage, boundaries, verification and
  links. Preserve vendored provenance and workbook trust details. Record batch paths and findings in plan history.
- [ ] `bun run beep docs check` passes with the standard, generator instructions, laws and command references
  updated. `bun run check` passes across fresh discovery of the root and every workspace with no baseline.
  Inspect the final diff with `git diff origin/main...HEAD` for temporary exemptions left behind.

## Decisions

- [Coverage](../../explorations/readme-standards/decisions/2026-12-15-coverage.md)
- [Workspace outline](../../explorations/readme-standards/decisions/2026-12-15-workspace-outline.md)
- [Root outline](../../explorations/readme-standards/decisions/2026-12-15-root-outline.md)
- [Generator inputs and initial state](../../explorations/readme-standards/decisions/2026-12-15-new-package.md)
- [Static checks](../../explorations/readme-standards/decisions/2026-12-15-checks.md)
- [Staged rollout](../../explorations/readme-standards/decisions/2026-12-15-readme-rollout.md)
- [Brief approval](../../explorations/readme-standards/decisions/2026-12-15-readme-brief.md)
