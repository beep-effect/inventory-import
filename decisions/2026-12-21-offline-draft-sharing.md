---
type: Decision
title: "Share the draft automatically after rechecking access"
date: 2026-12-21
state: answered
chose: benjamin
asked: dialog
options:
  - "Automatically stage the file and sync edits after rechecking the same member, organization and edit permission. Explain sharing when the file is chosen so recovery and collaboration resume without an extra step."
  - "Keep the new draft private on this device until the operator selects Share and check. This prevents surprise uploads, but colleagues and other devices cannot recover it before that step."
recommended: "Automatically stage the file and sync edits after rechecking the same member, organization and edit permission. Explain sharing when the file is chosen so recovery and collaboration resume without an extra step."
answer: "Automatically stage the file and sync edits after rechecking the same member, organization and edit permission. Explain sharing when the file is chosen so recovery and collaboration resume without an extra step."
decides: explorations/local-first-import
---

# Share the draft automatically after rechecking access

## Question

When the operator reconnects with a new offline file, when should colleagues gain access to the draft? Today an uploaded import is visible to the organization. Either choice still requires the operator to press Confirm online before inventory changes.

## Answer

I chose automatic staging and synchronization after rechecking the same member, organization and edit permission. Explain sharing when the operator chooses the file. The agent recommended the same.

## Rationale

A manual Share and check step would leave the only copy on one device longer and delay colleagues. Once the server accepts the draft, use the existing [organization review access](../packages/catalog/domain/src/Draft/ImportReview.query.ts). Keep in-progress transfer and pending edits visible. A connection alone confers no authority. If the member or organization has changed, the original work stays separate and nothing is sent as the new identity.

The [explicit online Confirm](2026-12-21-offline-import-scope.md) still controls writes to inventory. Syncing a draft can make it visible to colleagues without submitting it.

## Reverse

A new decision can add an explicit sharing step for new local files. Preserve already shared drafts and label the private state before changing the default.
