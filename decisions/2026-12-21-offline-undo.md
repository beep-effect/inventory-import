---
type: Decision
title: "Undo cancels a never-sent edit and preserves local Redo"
date: 2026-12-21
state: answered
chose: benjamin
asked: dialog
options:
  - "Cancel the unsent edit locally and keep Redo on this device until a new edit or Confirm. Colleagues never see the abandoned value. If delivery is uncertain, check the original receipt first."
  - "Replay both the edit and Undo to preserve the full shared history and cross-device Redo. This can briefly expose the abandoned value and create a conflict with someone else’s edit."
recommended: "Cancel the unsent edit locally and keep Redo on this device until a new edit or Confirm. Colleagues never see the abandoned value. If delivery is uncertain, check the original receipt first."
answer: "Cancel the unsent edit locally and keep Redo on this device until a new edit or Confirm. Colleagues never see the abandoned value. If delivery is uncertain, check the original receipt first."
decides: explorations/local-first-import
---

# Undo cancels a never-sent edit and preserves local Redo

## Question

An operator changes the quantity on one row, SHH-9574, from 3,845 to 3,846 offline and then presses Undo before anything was sent. What should happen on reconnect? Today shared Undo and Redo come from steps the server recorded.

## Answer

I chose to cancel the edit locally when it has never been sent. Keep Redo on this device until a new edit or Confirm. If delivery is uncertain, reconcile the original command with its receipt first. The agent recommended the same.

## Rationale

Undo returns the one [sample row](../apps/inventory/public/samples/items_clean.csv) to 3,845. Replaying the abandoned value followed by Undo exposes it to colleagues and can conflict with their edits. Keep cancellation and the local Redo record together through a restart. A retry after a lost reply is a different case. It retains the original identity until its outcome is known. An accepted edit is undone through the ordinary shared history.

The [existing Redo rule](2026-11-29-what-redo-offers-once-the-undo-history-comes-from-the-server.md) still applies to recorded actions. A never-sent action does not create a shared step. A new action or Confirm ends its local Redo.

## Reverse

A new decision can require delivery of both actions. Define what a colleague may observe in between and test the ordering against a concurrent edit before switching.
