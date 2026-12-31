---
type: History
title: Prepare a private CSV and reopen it from a cold browser
description: How the signed permission, static files and catalog worker fit together for the local rehearsal.
---

# Prepare a private CSV and reopen it from a cold browser

[Steps 2 and 3](../PLAN.md) connect the [private writer](2026-12-21-worker.md) to a separate page for
one synthetic file. The regular importer still talks to the server. It has no link into this rehearsal.

## What a prepared browser can do

The [preparation page](../../../apps/inventory/src/web/Offline/Prepare.screen.tsx) names the member and
organization. It says who can read the local files, when access ends, what signing out removes and why the
server cannot restore the work. It offers a way to stay online. After an explicit press, the browser checks
the static files, asks for persistent storage and writes a random marker through the database worker.
A second worker must read the same marker before the page can report readiness. The page reports a
refusal of persistent storage separately.

The [local issuer](../../../packages/access/host/src/internal/offlineAccess.ts) checks the active session
against the seed and the membership directory. It signs the origin, opaque account and membership handles,
role, check time, session end and deadline. The earlier of 24 hours and the session end wins.
The [permission check](../../../apps/inventory/src/web/Offline/Permission.browser.ts) verifies the pinned
key, the signed bytes and the clock before drawing a row or accepting a change. The signature cannot conceal
a file from someone who controls the browser profile. A disconnected device learns of a role change only
when it checks again. A replacement issuer derives the same signing key for the same local secret and origin.
Changing the secret invalidates the pin and requires fresh preparation.

The [shell](../../../apps/inventory/src/web/Offline/Shell.browser.ts) installs a complete set of
integrity-checked files before registering the new worker. Earlier rehearsal tabs can keep their version.
The worker answers only the exact local navigation and listed static requests. Only the dedicated database
worker may evaluate Wasm. The page keeps its normal script policy.

## What survives interruption

The [file handoff](../../../apps/inventory/src/web/Offline/Files.browser.ts) admits the clean sample or
the same bytes with the first heading changed to `Bin X7`. The browser checks the file against the built
size and digest. The existing saved-file store holds the original Blob. A private file identifier in the
enrollment index lets a restart finish an interrupted read. The [CSV adapter](https://github.com/beep-effect/inventory-import/blob/487a579a8508b8bfd805673c2ed0ba4c152a7b9b/packages/catalog/web/src/Reading/LocalCsv.rules.ts)
uses the existing reader and the ordered chunks it emits. Staging commits all chunks together.

[Match](../../../packages/catalog/web/src/Match/OfflineMatch.screen.tsx) and
[Review](../../../packages/catalog/web/src/Review/OfflineReview.screen.tsx) use the catalog's rules.
The original cells stay unchanged. Mapping choices and quantity edits describe how to review them.
The review labels all inventory comparisons pending. There is no Confirm action. The save indicator changes
only after the worker replies. Reopening a failed edit reads the committed revision.

[Cleanup](../../../apps/inventory/src/web/Offline/Cleanup.browser.ts) locks the departing scopes before
erasing their files. A blocked deletion leaves a durable marker for the next start. A timeout keeps the
work locked. Erasing one removed membership requires a verified removal for its original scope.
The role, deadline, session and account checks are exercised by the [access tests](../../../apps/inventory/test/web/Offline/Access.test.ts)
and [issuer tests](../../../packages/access/host/test/OfflineAccess.test.ts).

## Checks and limits

The integration copy used the writer from [PR #2297](https://github.com/beep-effect/inventory-import/pull/2297).
Its ordinary production build passed its identity check. Its output contained no rehearsal shell, PGlite
assets or grant issuer. The separate Chromium 159.0.8154.112 rehearsal showed 14 of 15 fields matched
when column A was named `Bin X7`. After mapping it to SKU and changing SHH-9574 from 3,845 to 3,846,
a cold restart showed 3,846 and two pending actions. The failed 3,999 edit remained visible as unsaved.
This run used an integration copy with the journey harness. It predates the final branch and its CI run.

[Step 4](../PLAN.md) owns the repeatable command,
its recorded measurements, request counts and the separate online regression run.

## Review of the first hosted run

[The contract check](https://github.com/beep-effect/inventory-import/actions/runs/50992293121/job/157426598426)
rejected the intersection used to describe the signed claim on the wire. Each variant now spells out its
fields. Only a grant carries the role and expiry times. The schema and generated equality test are unchanged.

[The similar code report](https://github.com/beep-effect/inventory-import/actions/runs/50992293121/job/157426598173)
returned 19 pairs before its discovery limits. Each has a recorded verdict. In particular, reserving a file,
recording a revision and removing an incomplete file share the enrollment lock but require different checks.

[The audit](https://github.com/beep-effect/inventory-import/pull/2301#issuecomment-7940119446) estimated
coverage for 15 functions. The browser journey exercises recovery and access transitions. It does not measure
branch coverage. The two encoded types follow the schema convention. Vite loads the service worker and the
migration fixture by path, so both remain explicit entry points.

[The URL advisory](https://github.com/beep-effect/inventory-import/pull/2301#issuecomment-7940124161)
concerns the permission request. The browser derives its origin from the current page only in rehearsal mode
on 127.0.0.1. It uses a fixed path, requires the same origin and rejects redirects. No file field selects a host.

## Review of recovery and sign-out

[The application review](https://github.com/beep-effect/inventory-import/pull/2301#pullrequestreview-6455175964)
found that restarting the issuer could prevent a browser from verifying a downgrade or removal. The issuer
test now recreates the handler before each response. The browser test checks a valid signed removal and
then changes one bit of its signature while keeping the same key and payload.

Sign-out marks the departing account's files for deletion before changing sessions. It can find a removed
membership even when the menu no longer lists it. A digest of the synthetic email and account handle
serves only this lookup. A blocked deletion holds the lock for its own database and leaves the index free
for other accounts. A failed mark stops sign-out. A failed deletion leaves the files locked for a retry.

A failed reader leaves the saved file in place. A tab that learns of a newer revision during a read
checks again when the read ends. Redo follows the same Match or Review restriction as the writer.
After a failed permission check, the tab keeps an unsaved press out of the locked screen. A successful
check can offer Retry only for the same scope, file and revision. It never sends the press automatically.
