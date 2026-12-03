---
type: History
title: Step 12 closed, a command says whether npm's newest Alchemy release holds every block the code imports
description: What beep vendor alchemy ceiling reads and how it was checked, what it said on 2026-12-03, and the way out written in vendor/alchemy/README.md
from: goals/reference-grade
---

# Step 12 closed

`bun run beep vendor alchemy ceiling` reads every block of Alchemy the code imports (a name imported from a module of
`alchemy` or `@alchemy.run/*`, a name read off a namespace import, two deep where the first is a module, and a module
imported for nothing more), then the release npm tags `latest` of each package: its tarball checked against npm's
`sha512`, its declarations read in memory by TypeScript's checker. Each block not held is printed with the first file
that imports it, and the command fails; otherwise it says the way out of the pin is open. `--installed` reads the
packages in `node_modules` instead: they must hold every block, so a gap there is the command's own mistake.
`vendor/alchemy/README.md`, "The way out", says what is done on the day it passes.

## How it was checked

- `--installed` held all 182 blocks. Its first two runs did not, and each miss was the reader's: a checker taken
  before the files were opened (35 blocks of `alchemy` and `@alchemy.run/github` "not held"), then fixed.
- The pure parts have 12 tests (`test/AlchemyCeiling.test.ts`): a missing name, a missing name inside a module, a module
  the `exports` close with `null` or do not open, and the held cases beside them.
- Against npm, the first run found one block not held: `retiringClassesNeverHosted` from
  `@alchemy.run/cloudflare/Workers/LocalWorkerProvider`, imported only by the test of our own patch
  `01-local-dev-binds-no-retiring-class`, which adds it. The patches' tests are left out of the read: whether a patch
  still applies to a release is `beep patches check` and `beep patches prove`, step 2 of the way out.

## What it said on 2026-12-03

npm's `latest` of all seven packages the code imports is `2.0.0-beta.88`, published that morning, and it holds all 182
blocks: `Decision`, `Relation`, `Verify` and the rest of `@alchemy.run/domain` that the pin was kept for are in it.
The way out is open by names. Walking it (the five steps of the README, `check:full` among them) is the later goal
the command opens; whether to start it is Benjamin's.
