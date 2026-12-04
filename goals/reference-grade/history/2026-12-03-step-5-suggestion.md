---
type: History
title: "Check the fallback suggestion answer"
description: "Remove one unchecked constructor from catalog-domain and reconcile the evidence already on main."
---

# Check the fallback suggestion answer

The fallback suggestion uses the checked `SuggestAnswer` constructor. The digest supplies integer row numbers.
The name rule trims and checks each generated name. This adds no earlier refusal. The suggestion and endpoint suites
passed 31 tests on Node 22.23.4, including the case with no model that records a proposal and leaves the row alone.

[#991](https://github.com/beep-effect/inventory-import/pull/991) landed the [checked optimistic item edit](2026-12-03-step-5-item-editor.md).
The [local Chromium rehearsal](../../schema-and-unions/history/2026-12-03-step-11-rehearsal.md) in that PR ran at
`16d187f5`. The closing walk still needs a run at the reference commit containing the completed work.

On step 3, [#894](https://github.com/beep-effect/inventory-import/pull/894) landed the queue declaration and
[#991's readback](2026-12-03-queue-and-forward-only-readback.md) recorded the live ruleset. The
[deployment confirmation](../decisions/2026-12-03-keep-merge-queue-deployment-deferred.md) keeps deployment deferred.
The two-PR queue proof waits for the live queue.
