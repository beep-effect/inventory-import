---
type: Decision
title: "Bind the upload first and settle uncertain actions before replaying dependent work"
date: 2026-12-21
state: answered
chose: orchestrator
asked: delegated
options:
  - "Bind the original upload, verify mapping and row preconditions, then settle commands by identity and receipt"
  - "Send the latest local review as a replacement for the shared draft"
  - "Issue fresh command IDs on reconnect and rely on row equality"
recommended: "Bind the original upload, verify mapping and row preconditions, then settle commands by identity and receipt"
answer: "Bind the original upload, verify mapping and row preconditions, then settle commands by identity and receipt"
---

# Bind the upload first and settle uncertain actions before replaying dependent work

## Question

Which edits can be safely shared when a colleague has changed the draft or a response vanished?

## Answer

Under [Benjamin’s delegation](../CAPTURE.md), the agent chose the first option. Persist the upload key, accepted ID and ordered local intents separately. Map the accepted draft before its dependent row actions. Bind each action once to the observed view and a stable command ID. Reconcile refusals and uncertain delivery before continuing dependent work. An uncertain Undo requires a conclusive outcome or an atomic cancellation ruling.

## Rationale

[The D1 upload store](../../../packages/catalog/host/src/internal/importUploads.ts) keeps the first copy of a piece. [Live Review](../../../packages/catalog/web/src/Review/LiveReview.atoms.ts) waits for a read covering the receipt. A bulk replacement can erase another operator’s choices. Fresh IDs can create duplicate steps. Equality of final values proves neither authorship nor history.

Keep a server binding from scoped attempt key to upload and terminal outcome beyond the pending upload’s lifetime. Ignore stale ownership replies. A delayed begin after finish must still resolve to the original attempt.

When the operator undoes a send of unknown outcome, a blind retransmission could deliver an abandoned edit. A missing receipt while a send is in flight proves nothing. Serialize acceptance and cancellation for the same ID. Require an authoritative terminal outcome. Until resolved, show the outstanding action and block Confirm. See [the reconnect sequence](../research/04-offline-and-reconnect.md).

## Reverse

Replace delivery only with tests that lose each response, retry after restart, rematch one column, change one group and confirm in another tab while preserving a single history.
