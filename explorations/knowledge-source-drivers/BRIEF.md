---
type: Brief
title: Read a Google procedure and notice when it leaves scope
description: The first read-only provider contract, exercised offline for one user and one folder.
---

# Read a Google procedure and notice when it leaves scope

## Problem

An importer sees “Report shortages on Friday.” The author changes Friday to Thursday, then moves
the document out of the approved folder. A caller needs to distinguish the correction from a replay
and know when to stop using the document, even if the user can still open it elsewhere.

## Appetite

One driver package and one offline scenario in one goal. Stop at typed observations a caller can
consume. No live credentials, database, scheduler, knowledge publication or second provider.

## Sketch

1. Inject a delegated principal, folder ID and fake transport through an Effect test Layer. Bind each
   opaque checkpoint to that connection and folder. Reject reuse under a different identity.
2. Capture a start token before listing. Page direct, untrashed native Docs only. Check parent and
   type again on reads. Skip shortcuts, nested folders and unrelated change entries without fetching
   their bodies. A folder filter is application policy, not a Google OAuth scope.
3. Read the document with its tabs and retain the provider ID, version evidence, source link and
   tab locators. Observe available permissions. Missing permission information never grants access.
   If membership or version changes during hydration, discard the inconsistent result and recheck.
4. Replay changes since the start token. Return a page and continuation so a caller can acknowledge
   it after processing. A replay of the same file version must be identifiable. Recheck membership
   even when the text is unchanged. Treat a move, trash, removal or lost access as loss of eligibility
   for a previously included ID. Do not infer permanent deletion from a missing file.
5. Distinguish temporary failure from confirmed loss. Bound retries, honor retry delays, withhold
   unverified content and preserve the last acknowledged checkpoint on failure. If a cursor is rejected
   as invalid, request a scoped rescan. Reconcile absence only after a complete successful scan.

## Rabbit holes

- [Google scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) can
  expose more metadata than a folder needs. Before live use, prove the smallest workable grant and
  get approval for any broader visibility. Do not persist unrelated change records.
- Test the [resolved SDK](research/01-source-inventory.md) before adopting it. Isolate any incompatible
  read in a local Effect implementation and run the same HTTP fixtures. Leave global overrides alone.
- A user losing folder access can invalidate every prior result. Exercise this separately from one
  unavailable file. The caller owns storage, withdrawal and propagation to derived knowledge.

## No-gos

No writes to providers, domain-wide delegation, recursive traversal, public sharing, browser scraping,
model calls or raw content in traces. No universal connector abstraction before a second source proves it.

## Map

Proposed goal **google-workspace-driver**. First vertical slice from synthetic HTTP through a typed
read, an edit and loss of eligibility to a test caller.

| Part | Starting point and check |
| --- | --- |
| Driver | NET-NEW @beep/google-workspace under packages/drivers/google-workspace. Follow [driver conventions](../../docs/standards/new-packages.md) and [QuickBooks](../../goals/quickbooks-online-driver/SPEC.md). Schema first, then service, then Layer. |
| Transport | [Distilled operation inventory](research/01-source-inventory.md). NET-NEW adapter. Compile and replay actual wire shapes including paging and a throttled response. |
| Caller | NET-NEW test Layer and fixtures. Observe Friday once, Thursday once after replay, then a withdrawal without text. Prove cross-folder cursor rejection, denied access, failed page recovery and no secret or prose leakage. |
| Later sources | [Inventory](research/01-source-inventory.md). Slack after thread access is understood, Day AI after tool coverage is pinned, HubSpot with Wave F, AI archives after format and permission evidence, Hobbes after an approved interface exists. No order committed beyond Google. |
