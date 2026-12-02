---
type: History
title: "Step 7, part 6: the rest of C04"
description: The last of the CLI's C04 path places, moved onto checked strings and codecs or kept with the orchestrator's reasons; 419 waits for the vendor-sync fix.
from: goals/schema-and-unions
---

# Step 7, part 6, 2026-12-01

Part 5 left 17 lines of C04. Part 6 settles 16 of them. 419 (`VendorSync.task.ts`'s upstream manifests) waits
for #641, which changes the same file.

**Moved, 8 lines:**

| Line | Schema | File |
| --- | --- | --- |
| 5 | `LocalPath` | `Sync.rules.ts` |
| 83 | `DecisionFile`, `DecisionFileName` | `Decisions.schema.ts` |
| 109 | `ExportPattern` into `ExportPatternParts` | `EffectIdioms.schema.ts` |
| 160 | `BlockCode`, `BlockTest` | `BlockFiles.check.ts` |
| 171 | `ModuleFile`, `RootCodeFile`, `BesideCodeFile` | `Boundaries.check.ts` |
| 226 | `WorkflowFile`, `ManifestFile` | `Scripts.check.ts` |
| 252 | `ScreenFile`, `DefaultsTest`, `SourceFile`, `BusinessFile` | `defaultsCode.ts` |
| 406 | `IncludeEntry` into `PathCover` | `Scratch.task.ts` |

Each class of file keeps its own law's reading, as the test-file decision asks. Line 5 had been proposed for keeping
as a path rewrite, but it is a predicate (`isLocalPath`), so it moved.

**Kept, 8 lines**, each the orchestrator's choice on 2026-12-01, with the reason in its census line:

- 4 and 306: pure rewrites of a path (`./` taken off; `.` and `..` worked out). A codec would only wrap the function.
- 173 and 224: regular-expression scans of another language's text (a stylesheet, `vite.config.ts`).
- 192, 271 and 289: a package.json export target. A malformed target must stay a law's finding, named for the person,
  never a decode failure of the whole manifest. The laws ask a target different questions, and a decoded union would
  add no case they tell apart.
- 388: git's change status. A malformed status must stay the rule's sentence, never a decode failure of the whole
  diff.

No value, branch or sentence changed for a valid input.

**Left in C04:** 419, after #641.
