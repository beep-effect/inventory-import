---
type: Decision
title: "Start a new file offline and confirm online"
date: 2026-12-21
state: answered
chose: benjamin
asked: dialog
options:
  - "Start a new file offline, match columns, review and save edits. Reconnect for a fresh check and explicit Confirm so the operator sees current totals."
  - "Resume an import already opened online. This gets offline editing sooner, but a new CSV or XLSX must wait for a connection."
  - "Start and review a new file, then queue Confirm offline. This allows unattended submission on reconnect and needs rules for changed totals or inventory."
recommended: "Start a new file offline, match columns, review and save edits. Reconnect for a fresh check and explicit Confirm so the operator sees current totals."
answer: "Start a new file offline, match columns, review and save edits. Reconnect for a fresh check and explicit Confirm so the operator sees current totals."
decides: explorations/local-first-import
---

# Start a new file offline and confirm online

## Question

An operator has signed in on this device before and now has no connection. How far should the first local-first import take them? Today the browser reads the file, but sends the rows to the server before Review.

## Answer

I chose to start a new file offline, match columns, review and save edits. Reconnect for a fresh check and explicit Confirm so the operator sees current totals. The agent recommended the same.

## Rationale

A delivery can arrive while the warehouse is disconnected. The operator should be able to work from the CSV or XLSX in hand. Waiting for the first online upload would strand the delivery. Submitting a queued Confirm on reconnect could commit a plan the operator never saw. Restoring the connection may synchronize draft work. Only a new, explicit press after the current check can authorize item writes.

Keep [saved progress](../docs/standards/saved-progress.md), the [five outcomes](../CLAUDE.md#rules-for-an-import) and the [stored result](../docs/standards/after-confirm.md). A device save is a draft. It never counts as an imported item.

## Reverse

A new product decision can restrict offline work to previously opened imports or define the exact plan and expiry a deferred Confirm would authorize. Revisit the reconnect tests and confirmation wording with that decision.
