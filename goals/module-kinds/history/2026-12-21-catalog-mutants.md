---
type: History
title: All 338 catalog mutants on December 21
description: The complete catalog run caught every mutation, including all 229 keys from the model move.
---

# All 338 catalog mutants on December 21

I ran `bun run beep mutants packages/catalog/domain --all --jobs 1` starting at
`301baff581`. During the run I committed the registry evidence as `301771771f`.
Only the goal's PLAN and SPEC changed. Both commits have the same Git tree for
`packages/catalog/domain`, `1decdf6cc7dcfac161f4c4297a01d1f805acbd3d`.

The command exited zero after 11,403 seconds. Each key in the catalog's
`mutants/mutants.json` had exactly one result. I matched the keys against
`packages/catalog/model/mutants/mutants.json` at `d9d42b6737` (#65) to count the
original cases separately. No case timed out or escaped detection.

| Cases | Rule | Proof | Story | Total |
| --- | ---: | ---: | ---: | ---: |
| Keys from #65 | 139 | 44 | 46 | 229 |
| Later keys | 58 | 14 | 37 | 109 |
| All keys | 197 | 58 | 83 | 338 |

The runner reported 325 matches and 13 improvements. A rule caught each of the
following changes where the trial had only a story.

- From #65 — `stage-viewer`, `stage-staged`, `stage-f-organizationId`, `stage-f-rows`, `stage-f-columns`, `stage-f-by`.
- Later — `begin-already`, `discard-by`, `stage-notuploading`, `stage-upload-by`, `stage-f-finished-by`, `stage-only-finished`, `stage-only-staged`.

This run covers every catalog mutant. The repository's `check:full` includes a
sample alongside its other checks and requires its own result.
