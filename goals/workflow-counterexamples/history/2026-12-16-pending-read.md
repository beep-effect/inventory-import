---
type: History
title: Reading a decision while notification waits
description: Both runners returned the previous snapshot after a synthetic recipient had seen approval and before notification finished.
---

# Reading a decision while notification waits

The [contract reader](2026-12-16-launch.md) asked what a read can observe during an action.
The coordinator checked this before the blind challenge, with a one-off Bun probe against
`c46ee6a8fd0f907618d8b6fd7a0ee65274896ad5`. This example was available during search design.

Use a two-state definition with one event. Approve takes Draft to Approved, an ending state.
Its first action appends approve to an independent list. Its second signals entry and waits
on a deferred release. Start the send on a child fiber. After entry, read the run, release
the notification, join the send and read again. No failure or competing send is needed.

| Runner | Recipient before release | Read before release | Send exit | Read after release |
| --- | --- | --- | --- | --- |
| Memory | approve | Draft, zero steps | Finished | Approved, one step |
| Engine with InMemory | approve | Draft, zero steps | Finished | Approved, one step |

The [runner](../../../packages/foundation/modeling/workflow/src/WorkflowRunner.ts) reads the stored
snapshot directly. The per-run permit orders sends. A read of the last completed transition
can therefore disagree with an action that has already reached its recipient. A caller that
needs a settled decision might instead expect to wait until the send exits. Waiting would
also affect a caller reading from inside an action that must finish before the send can exit.

This observation alone establishes neither a violation nor a production requirement.
