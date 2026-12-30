---
type: Decision
title: "Acknowledge a local save only after commit and preserve work on storage failure"
date: 2026-12-21
state: answered
chose: orchestrator
asked: delegated
options:
  - "Keep the last saved draft, show the unsaved change and offer retry or a safe return to online work"
  - "Continue in memory and try saving again in the background"
  - "Clear all local data and prepare a new workspace"
recommended: "Keep the last saved draft, show the unsaved change and offer retry or a safe return to online work"
answer: "Keep the last saved draft, show the unsaved change and offer retry or a safe return to online work"
decides: explorations/local-first-import
superseded_by:
  - "decisions/2026-12-30-a-reserve-is-given-up-first-when-the-disk-is-full#first release replaceable comparison data and mark the resulting gap"
---

# Acknowledge a local save only after commit and preserve work on storage failure

## Question

The browser runs out of space while changing 3,845 to 3,846. What can the operator rely on after closing the tab?

## Answer

I [delegated the remaining choices](../explorations/local-first-import/CAPTURE.md). The agent chose its recommendation. Show 3,846 as unsaved until the draft and its queued action commit together. Keep 3,845 as the last saved value on failure. Keep the unsaved input visible for retry while the tab remains open. Block sharing and Confirm based on unsaved state. Warn before leaving.

## Rationale

A memory-only fallback can silently lose a shift. Resetting the database can destroy private drafts. First release replaceable comparison data and mark the resulting gap. If durable storage is unavailable before starting, explain that offline access is unavailable and retain the existing online path when connected. Do not upload the file as a side effect of a storage error.

Follow [saved progress](../docs/standards/saved-progress.md) and the [sign-out warning](2026-12-03-sign-out-erases-what-the-browser-kept-and-asks-if-something-is-unsent.md). A user or browser can erase site data. Explain that a purely local draft cannot be recovered from the server after such a loss.

## Reverse

Before adopting another storage strategy, prove an operator can distinguish an unsaved edit, a device save and a shared change across reload, quota failure and eviction.
