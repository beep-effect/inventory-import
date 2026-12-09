---
type: Decision
title: "An orphaned package folder holding only build outputs is removed without asking"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "Remove if only build outputs"
  - "Remove whatever is inside"
  - "List only, remove on request"
recommended: "Remove if only build outputs"
answer: "Remove if only build outputs"
decides: goals/check-footprint#16
---

I chose what the clean-up does with an
[orphaned package folder](2026-12-08-orphan-folders-a-stale-folder-is-an-orphaned-package-folder.md): it deletes the
folder and prints one line when everything inside is one of the outputs `bun run beep purge` removes (`dist`,
`dist-ssr`, `.turbo`, `node_modules`, `.data/docs`, `test/doc-examples`, `test/Encoded.types.test.ts`). A folder
holding anything else, such as a local database, a `.dev.vars` or an untracked source file, is kept and named with
why. The agent recommended the same.

Everything on that list is made again by an install or a check, so nothing a person wrote can go. This is the first
leftover removed unasked; the others stay
[removed on request](2026-12-04-check-footprint-the-hooks-old-unmarked-leftovers.md), since they may be another
session's work, and an orphan of build outputs is nobody's.

Turned down: removing whatever is inside, which would take a moved package's local D1 data on a branch switch, and
listing only, which leaves someone to remember the removal.

To reverse: drop `--remove` from the hook's jobs, and the orphans are listed only.
