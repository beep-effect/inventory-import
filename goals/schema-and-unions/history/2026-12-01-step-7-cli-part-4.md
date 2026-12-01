---
type: History
title: "Step 7, part 4a: git's records read through schemas"
description: The second part of the CLI's C01 places, the records read out of git's answers, moved onto GitAnswer.schema.ts; the pure rules files kept; what part 4b takes.
from: goals/schema-and-unions
---

# Step 7, part 4a, 2026-12-01

Part 3 left 32 lines of C01 that read a record out of a tool's answer, not just its lines. Part 4a takes those that
read git's own records. It is built on part 3's readers (`readerOf` in `Text.schema.ts` makes one for any total codec
from a tool's text).

`packages/tooling/tool/cli/src/GitAnswer.schema.ts` holds five codecs. Each takes a tool's text to its records,
drops a line that holds no record (as the hand code did), and has a reader:

- `GrepHits` (`GrepHit`: file and line) for `git grep -n`.
- `PullMerges` (`PullMerge`: commit, onto, head, number) for main's first-parent log of pull request merges.
- `MergeLines` (`MergeOfTwo`: commit, day, two parents) for `--format=%H%x09%cs%x09%P`.
- `CommitSubjects` (`CommitSubject`: commit and subject) for `--format=%H%x09%s`.
- `RemoteRefs` (`RemoteRef`: commit and ref) for `git ls-remote`.

Encoded, each record is the start of the line git printed for it.

**Moved, 7 lines:**

- 178, 197 and 214: ConflictMarkers, Keys and PrivatePaths read `GrepHits`. ConflictMarkers' `Hit` interface and
  `hitOf` are gone.
- 46: CheckReplay reads `PullMerges`. `Merged` and `mergedOf` are gone.
- 76: Conflicts' `replay` takes a `MergeOfTwo`, so its `getOrElse` walls are gone.
- 370: Reverts reads `CommitSubjects`.
- 359: Pr's ls-remote reads `RemoteRefs`, its diff reads `readLines`, and the clone's name reads `RepoPath` through
  a new `readRepoPath`.

**Kept, 6 lines** (60, 75, 120, 122, 125 and 126). Each is in a pure rules file (`Ci.rules.ts`, `Conflicts.rules.ts`,
`InfraSetup.rules.ts`) whose inputs and tests are the tool's text. As the decision says, it moves when its effectful
caller decodes first and hands it the records.

One reading changed for text git does not print. Keys and PrivatePaths named a place by the text before a line's
second colon. They now use the hit's file and line, which differ only for a path that holds a colon followed by
digits and a colon. The CLI's 2,020 tests pass.

**Part 4b, 15 lines.** These read something other than git's records:

- 21, 280, 386 and 387: status and diff records in `-z` and porcelain forms.
- 371: cat-file's batch, with its "missing" sentinel.
- 110: `id -u`'s number.
- 185 and 186: tsgolint's summary.
- 344: a patch's header.
- 357: the pull request number in gh's printed address.
- 374 and 376: the session settings.
- 385: a cherry-pick's line.
- 393: a conventional subject.
- 415: the compiler's file list.

The four path-kind lines (200, 203, 288 and 325) go with C04's `RepoPath`.

**Part 4b, as it landed.** 13 lines moved and 2 kept.

- New codecs in `GitAnswer.schema.ts`: `StatusEntries`, `StatusPaths`, `Renames`, `RawChanges`, `CherryPickedFrom` and
  `BlobLines`.
- New local codecs where one command reads them: `Uid`, `UnmatchedLog`, `PrNumberFromAddress`, `TitlesOn` and
  `ProgramFiles`.
- `PatchText` is beside `PatchRead`.
- Kept: 186 and the rest of 376 are trims of a tool's text written into a message. 393 is a pure rules file.

Two readings changed:

- AlchemyRepin's uncommitted files no longer list a rename's first name as a file of its own.
- Reverts reads a file missing at both ends as the same copy, which already found no revert.

The CLI's 2,031 tests pass.
