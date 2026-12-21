---
type: Decision
title: "Lock offline access after 24 hours or at session expiry, whichever comes first"
date: 2026-12-21
state: answered
chose: benjamin
asked: dialog
options:
  - "Up to 24 hours after the last successful online permission check, capped by session expiry. This covers a shift and bounds stale access."
  - "Until the last verified session expires, up to seven days. This covers longer outages but delays enforcement of access changes."
  - "Only while the verified tab stays open. This limits access on unattended terminals, but reopening a closed browser requires a connection."
recommended: "Up to 24 hours after the last successful online permission check, capped by session expiry. This covers a shift and bounds stale access."
answer: "Up to 24 hours after the last successful online permission check, capped by session expiry. This covers a shift and bounds stale access."
decides: explorations/local-first-import
---

# Lock offline access after 24 hours or at session expiry, whichever comes first

## Question

How long may an opted-in browser reopen the inventory copy without checking permissions online? The normal session lasts seven days. A disconnected device can’t learn about a revoked role until it reconnects. At expiry the app would lock the copy, preserve unsent drafts, and require an online check.

## Answer

I chose up to 24 hours from the last successful online permission check, capped by the verified session’s expiry. Lock the copy at that point, preserve unsent drafts and require an online check before reopening. The agent recommended the same.

## Rationale

The [normal session](../packages/access/host/src/AuthOptions.config.ts) can last seven days. Leaving offline access open that long delays a role change for days. Requiring the original tab to stay open makes an accidental close during a shift costly. A day covers a shift and lets an [opted-in operator](2026-12-21-offline-access-opt-in.md) reopen the browser.

The clock starts with a successful permission check for that member and organization. Opening a tab, reading a cached response or making a local edit cannot extend it. Check the deadline on entry, wake and while in use. A known denial takes effect immediately. Expiry locks work in place. Explicit [sign-out](2026-12-03-sign-out-erases-what-the-browser-kept-and-asks-if-something-is-unsent.md) still warns and clears it. The app cannot detect a remote revocation while disconnected.

## Reverse

Change the offline duration or the reopen rule by a new decision. Update the displayed deadline and expiry tests, including an earlier session expiry and a restart.
