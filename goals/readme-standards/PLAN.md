---
type: Plan
title: README standards implementation plan
description: Prove generation and validation together, protect new workspaces and migrate the existing inventory before removing the baseline.
---

# README standards implementation plan

The [specification](SPEC.md) owns acceptance. The [brief](../../explorations/readme-standards/BRIEF.md)
shows the sample output. No design blocker remains.

| # | Step | Status |
| --- | --- | --- |
| 1 | Refresh workspace discovery. Generate a foundation package with a description, validate its guide and prove an added public export invalidates smoke-test-only usage. | done |
| 2 | Cover the root, libraries, tools and apps with Markdown and manifest fixtures. Check local facts and report actionable failures without executing examples. | done |
| 3 | Extend generation to all families. Update parity fixtures, callers, standards and agent guidance. Ship steps 1–3 together under the normal check with a shrinking baseline for existing violations only. | doing |
| 4 | Migrate the root and app guides. Verify launch paths, navigation and existing setup guidance. Record the reviewed paths and reduce the baseline. | todo |
| 5 | Migrate remaining packages by family in reviewed batches. Preserve specialist detail, verify examples and remove resolved violations after each batch. | todo |
| 6 | Remove the baseline and its handling. Rediscover all workspaces, run the acceptance checks and record final coverage and review evidence. | todo |

## History

- The root workspace globs matched 84 manifests. The first strict run identified 85 affected paths,
  including 79 missing guides. The temporary list records exact path and message pairs.
- Generator and checker fixtures passed for all fourteen family variants. The smoke-only example fails
  after a public export or binary appears. A separate test checks the root outline and preview.
