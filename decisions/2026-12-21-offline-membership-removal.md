---
type: Decision
title: "Clear offline data on confirmed membership removal"
date: 2026-12-21
state: answered
chose: benjamin
asked: dialog
options:
  - "Clear that organization’s inventory copy, draft and three edits on confirmed removal. Explain the loss without exposing the rows. This prevents access or replay under a replacement membership."
  - "Clear the inventory copy but quarantine the unsent draft for administrator-assisted recovery. This preserves work and requires a separate recovery and retention policy."
recommended: "Clear that organization’s inventory copy, draft and three edits on confirmed removal. Explain the loss without exposing the rows. This prevents access or replay under a replacement membership."
answer: "Clear that organization’s inventory copy, draft and three edits on confirmed removal. Explain the loss without exposing the rows. This prevents access or replay under a replacement membership."
decides: explorations/local-first-import
---

# Clear offline data on confirmed membership removal

## Question

Suppose an operator has one unsent draft with three edits and the server confirms they were removed from the organization. Rejoining creates a new member ID. What should the browser do with that organization’s local data? A timeout or expired session would only lock it.

## Answer

I chose to clear that organization’s local inventory, the unsent draft and all three edits when the server confirms removal. Explain the loss without exposing the rows. The agent recommended the same.

## Rationale

[Rejoining creates a fresh member ID](2026-12-15-a-removed-person-can-be-added-again.md). Keeping a quarantined file would retain the former member’s business data and require an administrator recovery process. Stop active reads and sends and clear all of the removed membership’s local files, pending actions, cached rows, cursors and opt-in across tabs. Other memberships and server records stay intact. Rejoining cannot revive the old work.

Only a definitive removal for the original membership authorizes this cleanup. An expired session, an uncertain response or a network outage [locks the data](2026-12-21-offline-permission-window.md) and preserves the draft until the app can verify access. A role change within the same membership is distinct.

## Reverse

Define who can recover a quarantined draft, where it is held and when it expires before changing the rule. Data already cleared cannot be recovered by that decision.
