---
type: Plan
title: README standards implementation plan
description: Prove generation and validation together, protect new workspaces and migrate the existing inventory before removing the baseline.
---

# README standards implementation plan

The [specification](SPEC.md) owns acceptance. The [brief](../../explorations/readme-standards/BRIEF.md)
shows the sample output. No design blocker remains. Implementation has not started.

| # | Step | Status |
| --- | --- | --- |
| 1 | Refresh workspace discovery. Generate a foundation package with a description, validate its guide and prove an added public export invalidates smoke-test-only usage. | todo |
| 2 | Cover the root, libraries, tools and apps with Markdown and manifest fixtures. Check local facts and report actionable failures without executing examples. | todo |
| 3 | Extend generation to all families. Update parity fixtures, callers, standards and agent guidance. Ship steps 1–3 together under the normal check with a shrinking baseline for existing violations only. | todo |
| 4 | Migrate the root and app guides. Verify launch paths, navigation and existing setup guidance. Record the reviewed paths and reduce the baseline. | todo |
| 5 | Migrate remaining packages by family in reviewed batches. Preserve specialist detail, verify examples and remove resolved violations after each batch. | todo |
| 6 | Remove the baseline and its handling. Rediscover all workspaces, run the acceptance checks and record final coverage and review evidence. | todo |
