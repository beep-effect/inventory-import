---
type: History
title: "Step 3: the Encoded drift tests leave git"
description: What step 3 of the merge-conflicts goal built, the turbo task that writes the drift tests, and how a drift was shown still to fail.
from: goals/merge-conflicts
---

# Step 3, 2026-11-29

Built on the branch `merge-conflicts/step-3-encoded-generated`, on Benjamin's answer
([generated and not committed](../../../explorations/merge-conflicts/decisions/2026-11-29-encoded-test-not-committed.md)).

- **The 26 files leave the index** (`git rm --cached`) and `.gitignore` names `**/test/Encoded.types.test.ts`.
- **`//#encoded:check` becomes `//#encoded:write`**, which runs `beep laws encoded --write`. Every package's `check`
  and `test` depend on it; `test` too, so Vitest never collects a file while it is written. Its outputs are the
  files, so a replay from turbo's cache puts them back. Its inputs gain every `package.json` (a package's exports
  name the import a test writes) and `.oxfmtrc.json` (oxfmt orders the imports), and leave the generated files out.
- **The law's check mode leaves the three `check` lines**, and `//#encoded:write` takes its place in them, since
  `config-sync` holds every root task named there. The type-check of the written file is the gate, as the brief says;
  `bun run beep laws encoded` without `--write` still says which file is missing, stale or not needed.
- **Proved**: with the kernel's file deleted and one written-out `Encoded` in `Text.schema.ts` changed from `string`
  to `number`, `turbo run check --filter=@inventory/kernel` wrote the file again and failed with TS2344 at
  `test/Encoded.types.test.ts`; restored, it passes. With two files deleted and nothing else changed, the task was a
  cache hit and both files were back.
- **Not covered**: a package's own `check` run outside turbo (`bun run --cwd packages/kernel check`) does not write
  the file; it type-checks what the last turbo run left, or fails to find it in a fresh checkout.
