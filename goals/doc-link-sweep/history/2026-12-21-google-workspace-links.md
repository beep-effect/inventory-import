---
type: History
title: Navigation in @beep/google-workspace
description: Two readers reviewed all 38 items and agreed on 24 edits. The transport header also changed.
---

# Navigation in `@beep/google-workspace`

Two independent readers used the [driver](../../../packages/drivers/google-workspace)
and the repository inventory at `fd11af8f56`. The source and targets matched the
checkout at `ed1501614b`. These readings took place in T3, outside the CLI's saved ballots.

Both readers asked for changes to 24 items, kept 11 and exempted the Vitest
default export. They differed on two items.

- I kept the introduction to `WorkspaceShape`. Its only member follows immediately.
  The member now links to the page and the failure that leaves the position intact.
- I edited the transport header. Six operations call five distinct SDK functions
  because the file and folder reads both call `Drive.getFiles`. The introduction
  now points to the transport and describes its retry and tracing policy.

The package inventory resolved 30 links with no missing directions or diagnostics.
Type checking, lint and all 12 tests passed. Removing JSDoc left identical source
bytes. Independent review of the edited commit and final reconciliation remain open.
