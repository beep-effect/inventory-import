---
type: Goal
title: Share an offline import after reconnecting
description: After a fresh check of the person's access, a draft made offline becomes one shared import with its choices in order, and inventory changes only when someone presses Confirm online.
status: done
from: explorations/local-first-import
carriedFrom: goals/inventory-comparison-feed
---

# Share an offline import after reconnecting

Benjamin chose [all three local-first goals, in order](../../explorations/local-first-import/decisions/2026-12-29-all-three-local-first-goals-are-built-in-order.md). This is the second. The [plan](PLAN.md) says what each step changes, in which files, and what proves it. Everything runs locally on synthetic data and nothing is deployed.

## Objective

A prepared editor chooses a CSV offline, matches a column and edits a cell. When the browser is online again and the server has confirmed the same member, organization and edit permission, the file and its choices go to the ordinary import, once and in order. Colleagues with import access then see one draft. A lost reply, a restart or a second tab makes no second draft and no second edit. Inventory changes only after a new press of Confirm in the online review.

## Non-goals

- No XLSX, no migration of existing browser data and no offer of offline import in the app itself. Those belong to `offline-import-readiness`, the third goal.
- No Confirm offline and no queued Confirm.
- No second review engine. After the handover the ordinary online Review shows the draft, its shared history and Confirm.
- No choices on a group of rows made offline. The local draft holds column matches and cell edits only.
- No change to who may see an import, and no recovery of a removed member's work by an administrator.

## Constraints

- D1 and the Alchemy model stay the only place an import or an item is written.
- The owner worker is the only sender of offline work, as [decided](../../explorations/local-first-import/decisions/2026-12-21-worker-ownership.md). No request happens inside a browser transaction.
- Each request names the member it was made for. The server refuses it when the session belongs to somebody else.
- A choice keeps its command ID and its payload from its first send to its outcome. A retry never gets a new ID.
- "Not found" is not proof that a request will never arrive. Only a recorded outcome or a recorded cancellation is.
- Sharing is offered by a setting of the server, off by default. With it off, reconnecting sends no draft work, as today.
- Logs and diagnostics hold counts, states and ages. They never hold a SKU, a cost, a cell value or a person.
- [Commands only](../../docs/standards/commands-only.md), [schema first](../../docs/standards/schema-first.md), pinned versions and synthetic data.

## Acceptance

`bun run beep app journey offline-import-sharing` is the journey step 8 adds. Where an item names a test instead, the plan's step names the package that holds it.

- [x] Before the file is chosen, the screen says that the draft will be shared with colleagues who can see imports once the browser is online and access is confirmed. Seen on screen in the journey.
      Each of the [20 runs](history/2026-12-30-twenty-runs-of-the-sharing-journey.md#the-20-runs) read "Colleagues who can see imports will see this one." on the file choice before a file was chosen.
- [x] After reconnecting, a second member of the organization sees one draft, with `Bin X7` matched to SKU and 3,846 for SHH-9574. A member of another organization does not see it. Seen on screen in the journey.
      In each of the [20 runs](history/2026-12-30-twenty-runs-of-the-sharing-journey.md#the-20-runs) Dana saw the draft with the match and 3,846, and Elena neither found it in her list nor at its address. The site held one import.
- [x] The reply to begin, to a piece, to finish, to a match and to an edit is lost in turn, and the browser restarts after each. There is still one draft, and each choice is recorded once. Proved by the journey.
      Each of the [20 runs](history/2026-12-30-twenty-runs-of-the-sharing-journey.md#the-20-runs) broke ten requests, five before the server had them and five after, and closed the browser after each. One import, one match and one edit were stored.
- [x] A begin that arrives after its upload finished, was discarded or expired answers for that first upload and starts no other. The same key with another file head is refused. Proved by the catalog host's tests on a migrated database.
      [The app's upload test](../../apps/inventory/test/server/UploadOnTheModel.slow.test.ts) begins again after a finish, a discard and an expiry on a migrated database. [The host's test](../../packages/catalog/host/test/Uploads.slow.test.ts) holds the key's binding to its first upload, and [the domain test](../../packages/catalog/domain/test/UploadRecordedFirst.test.ts) says that such a begin stores no row.
- [x] Choices arrive in the order they were made, and a choice that depends on an unresolved one waits. Proved by property tests of the delivery rules and by the worker's tests.
      [The property test of the rules](../../packages/catalog/domain/test/ChoiceDelivery.property.test.ts), [that of the delivery](../../packages/catalog/local/test/DeliverDraft.property.test.ts) and [the worker's tests](../../packages/catalog/local/test/DraftSender.test.ts) hold it.
- [x] Undo of a choice that was never sent sends nothing, and Redo restores it, also after a restart. Proved by the worker's tests.
      [The worker's tests](../../packages/catalog/local/test/SharedDraft.test.ts) hold it, with a new worker after the Undo and after the Redo.
- [x] Undo of a choice whose outcome is unknown ends in one of two ways: the choice was recorded and the shared history takes it back, or it is cancelled and a late copy of it is refused. Both orders of arrival are proved by the domain's tests and repeated by the journey.
      [The stories](../../packages/catalog/domain/test/Review.story.test.ts) and [the route's tests](../../packages/catalog/domain/test/WithdrawAct.api.test.ts) hold both orders. Each of the [20 runs](history/2026-12-30-twenty-runs-of-the-sharing-journey.md#the-20-runs) repeated both and read the decisions in force at the end.
- [x] A member who became a viewer sends nothing more. The draft is read-only within the permission window. The pause is still there after a reload and in a second tab. After edit permission returns, nothing is sent until the person chooses to resume. Seen on screen in the journey.
      Each of the [20 runs](history/2026-12-30-twenty-runs-of-the-sharing-journey.md#the-20-runs) read "Read only" as a viewer, after a reload and in a second tab, and again once the role was back. Nothing was sent until Resume sharing was pressed.
- [x] A confirmed removal clears that membership's file, choices, delivery records and copied inventory in all tabs, and leaves another membership's. An expired session or an unanswered check only locks. Proved by the journey.
      After the removal each of the [20 runs](history/2026-12-30-twenty-runs-of-the-sharing-journey.md#the-20-runs) found one file, one database and one membership, Elena's. An ended session and a check without an answer only locked. That the copied inventory goes too is held by [`removedWhileHeld`](../../apps/inventory/cli/src/commands/Journey/ComparisonAccess.task.ts), which the `inventory-comparison-feed` journey plays.
- [x] When another account signs in or another organization becomes active, no draft work is sent under it. Proved by route tests and the journey.
      [The session's tests](../../packages/access/host/test/SessionLookup.test.ts) refuse a request that names another member. In each of the [20 runs](history/2026-12-30-twenty-runs-of-the-sharing-journey.md#the-20-runs) neither another account nor another active organization sent work.
- [x] A choice the server refuses is shown with its reason, and a late copy of it cannot land after the device gave it up. When a colleague confirmed first, the stored Result is shown with the local choices it does not include. Seen on screen in the journey.
      Each of the [20 runs](history/2026-12-30-twenty-runs-of-the-sharing-journey.md#the-20-runs) read "Refused" with its reason, and the late copy was answered `WithdrawnSince`. After a colleague confirmed, the page read the stored Result with the 2 choices it lacks.
- [x] The shared draft still opens offline on this device until its import is confirmed and the stored Result was read here. Choices the Result does not include are listed first. Then the copy is gone, also after a restart and in a second tab, and a second offline file can be started. An import that a colleague confirmed counts the same. Seen on screen in the journey.
      Each of the [20 runs](history/2026-12-30-twenty-runs-of-the-sharing-journey.md#the-20-runs) read that the copy is gone after both kinds of confirm, also without a network and in a second tab, found no saved file, and started a second one.
- [x] While a choice of this device is waiting, uncertain or refused, Confirm on this device is blocked and says why. Seen on screen in the journey.
      Each of the [20 runs](history/2026-12-30-twenty-runs-of-the-sharing-journey.md#the-20-runs) pressed Import with choices uncertain, waiting, refused and held. The page said why, and no Confirm went out.
- [x] The online review compares with the inventory as it is then. With SHH-9574 changed to $13.45 after the file was chosen, the review shows $12.33 and $13.45 before Confirm. Seen on screen in the journey.
      Each of the [20 runs](history/2026-12-30-twenty-runs-of-the-sharing-journey.md#the-20-runs) read $13.45 in Items and $12.33 in the file before Confirm. 12.33 was stored after it.
- [x] Reconnecting, retrying and resuming send no Confirm. The stored items are unchanged until the press, and the journey counts one Confirm request after it.
      In each of the [20 runs](history/2026-12-30-twenty-runs-of-the-sharing-journey.md#the-20-runs) the inventory was the same until the press, and four confirmed imports sent four Confirm requests.
- [x] `bun run beep app journey offline-import-draft`, `inventory-comparison-feed` and `import-sample` still pass, the first still counting any upload or edit request as unexpected.
      All three passed on the revision of the [20 runs](history/2026-12-30-twenty-runs-of-the-sharing-journey.md#the-20-runs). [A test](../../apps/inventory/cli/test/Journey.test.ts) counts an upload or an edit as unexpected in the first.
- [x] The lost-reply, late-arrival and ownership drills pass at least 20 runs back to back on one unchanged revision. The [run count](../../explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date.md) replaces any wait for days.
      The [20 runs](history/2026-12-30-twenty-runs-of-the-sharing-journey.md#the-20-runs) passed on `40a3792d8c`, with none failed.

## Decisions

Benjamin chose:

- [The draft is shared after reauthorization](../../decisions/2026-12-21-offline-draft-sharing.md) and [Confirm waits for a fresh check and a press](../../decisions/2026-12-21-offline-import-scope.md).
- [Undo cancels unsent work and reconciles an uncertain send](../../decisions/2026-12-21-offline-undo.md).
- [A viewer keeps a read-only draft and resumes explicitly](../../decisions/2026-12-21-offline-role-change.md), [removal clears one membership](../../decisions/2026-12-21-offline-membership-removal.md) and [the permission window](../../decisions/2026-12-21-offline-permission-window.md).
- [The device keeps a shared draft until its import is confirmed](../../decisions/2026-12-29-the-device-keeps-a-shared-draft-until-its-import-is-confirmed.md).
- [One transaction path in the browser](../../explorations/local-first-import/decisions/2026-12-21-local-writers.md).

The agent chose these under his delegation, and he [confirmed them with the brief](../../explorations/local-first-import/decisions/2026-12-21-brief-confirmed.md):

- [Bind uploads and resolve uncertain delivery](../../explorations/local-first-import/decisions/2026-12-21-delivery-order.md).
- [One owner worker](../../explorations/local-first-import/decisions/2026-12-21-worker-ownership.md) and [the offline entry](../../explorations/local-first-import/decisions/2026-12-21-offline-entry.md).
- [A failed save blocks sharing and Confirm](../../decisions/2026-12-21-offline-save-failures.md) and [five provisional outcomes](../../decisions/2026-12-21-offline-provisional-review.md).

In force for the whole repository: [no deployments until further notice](../../decisions/2026-12-24-no-deployments-until-further-notice.md).
