---
type: History
title: "Step 7, part 5: the CLI's paths read through schemas (C04)"
description: The CLI's C04 places, the paths the laws and commands read by hand, moved onto checked strings and path codecs; two kept by decision; the seventeen C04 lines left.
from: goals/schema-and-unions
---

# Step 7, part 5, 2026-12-01

Cluster C04 holds the paths the CLI reads by hand: a regular expression on an ending, a closing slash added, a prefix
cut off. Part 5 moves them onto schemas. A class of file is a checked string asked with `S.is`. A path read for its
parts is a codec, encoded back where the path can be rebuilt, and one-way (`SchemaGetter.forbidden`) where it cannot.

**New schemas:**

| Schema | File | What it reads |
| --- | --- | --- |
| `CodeFile`, `TypeScriptFile`, `TestFile`, `ConfigFile` | `Text.schema.ts` | a code file, a TypeScript file, a test file (`idiomsCode`'s reading), a tool's configuration file |
| `FolderPath` (`readFolderPath`) | `Text.schema.ts` | a folder, given its closing slash |
| `InsideCheckout` | `Text.schema.ts` | a path relative to a checkout that stays inside it |
| `PathCover`, `CoverPath` (`isCoveredBy`) | `Text.schema.ts` | a written path as a folder (closing slash) or a file, for the laws' left-out and excepted lists |
| `KindKey`, `SpecifierKind` | `Kinds.schema.ts` | `./*.<kind>` ⇄ kind; the kind an import specifier names by its ending (one way) |
| `LedgerShard`, `LedgerPart` | `ledger.ts` | `ledgers/<law>.json` ⇄ law; a committed ledger part's folder and name |
| `LogName`, `PacketFolder` | `Decisions.schema.ts` | the two frozen logs; a packet folder with no closing slash |
| `StatePath` | `IdiomHook.schema.ts` | the state-path environment value, an empty one read as none (one way) |
| `ModuleName` | `moduleFoldersCode.ts` | a name in `beep.modules`, moved from `CreatePackage.schema.ts` into the law it belongs to |
| `NamedFile`, `NamedFilePath` | `componentNamesCode.ts` | a `.screen.tsx` or `.component.tsx` file's kind and stem (one way) |
| `ScriptFile` | `scriptsCode.ts` | a script file, by its ending |
| `BrowserCode`, `SpanHelpers`, `MetricsFile`, `MeterHelpers` | `failuresCode.ts` | the failures laws' classes of file |
| `CommitSha` | `Release.task.ts` | a commit's full hash |
| `HintablePath` | `SchemaIdiomHints.schema.ts` | a path the schema idiom hint reads |
| `GraduationPath` | `Scratch.task.ts` | where an experiment may graduate to |
| `FileSpec` | `Patches.schema.ts` | `file:<path>` ⇄ path |
| `PacketFromPath` | `Provenance.schema.ts` | a changed path, read for its goal or exploration (one way) |

Two helpers go with them: `alwaysRunWhy` (`CheckProfile.schema.ts`, one `AlwaysRunKind.match` for the two sentences
the check said twice) and `sourceRootOf` (`uiPackages.ts`, a UI package's source root, which four laws worked out
apiece).

**Moved, 32 lines:** 31, 44, 63, 89, 91, 113, 153, 175, 183, 195, 200, 203, 207, 208, 225, 228, 229, 249, 266, 270,
276, 285, 288, 299, 308, 325, 327, 346, 366, 391, 395 and 413. Two places the census did not list moved with them:
EventProps' source root (`sourceRootOf`), and Waits' excepted paths (`isCoveredBy`).

**Kept, 2 lines** (179 and 232), by the decision
`explorations/ideal-architecture/decisions/2026-12-01-each-cli-law-keeps-its-own-reading-of-a-test-file.md`: Throw
and Defaults keep their own reading of a test file, because a schema lane does not change which files a law reads.
Line 270's own place, `idiomsCode`, moved onto `TestFile`. One reading for all three is left for later, with the
count of files each law's verdict would change for.

No value, branch or sentence changed for a valid input. Three readings are worth naming:

- `CommitSha` is asked where the finding is made, not at the argument, so a hash that is not one still gives the same
  `CannotTell` finding.
- `ModuleName`'s count of a name listed twice stays the law's own, since it is said per name.
- `GraduationPath` reads "no space" as `^\S*$`, as the hand `/\s/` test did, so the repository's root (an empty
  path) still graduates.

**Left in C04, 17 lines:**

- 192, 271, 289 and 419: the export targets of a `package.json` (a string or a conditions object). They move
  together with a decoded `exports`, in a part of their own, since `Manifest` decodes them today as unknown.
- 4, 5 and 306: pure rewrites of a path (`./` taken off, `.` and `..` worked out). A codec would only wrap the
  function.
- 173 and 224: regular-expression scans of another language's text (a stylesheet's `@source`, `vite.config.ts`).
- 83, 109, 160, 171, 226, 252, 388 and 406: not yet read.
