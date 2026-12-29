---
type: Goal
title: Share an offline import after reconnecting
description: After a fresh check of the person's access, a draft made offline becomes one shared import with its choices in order, and inventory changes only when someone presses Confirm online.
status: active
from: explorations/local-first-import
carriedFrom: goals/inventory-comparison-feed
---

# Share an offline import after reconnecting

Benjamin chose [all three local-first goals, in order](../../explorations/local-first-import/decisions/2026-12-29-all-three-local-first-goals-are-built-in-order.md). This is the second. The [plan](PLAN.md) says what each step changes, in which files, and what proves it. Everything runs locally on synthetic data and nothing is deployed.

## Objective

A prepared editor chooses a CSV offline, matches a column and edits a cell. When the browser is online again and the server has confirmed the same member, organization and edit permission, the file and its choices go to the ordinary import, once and in order. Colleagues with import access then see one draft. A lost reply, a restart or a second tab makes no second draft and no second edit. Inventory changes only after a new press of Confirm in the online review.

## Non-goals

- No XLSX, no migration of existing browser data and no offer outside the rehearsal build. Those belong to `offline-import-readiness`, the third goal.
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

- [ ] Before the file is chosen, the screen says that the draft will be shared with colleagues who can see imports once the browser is online and access is confirmed. Seen on screen in the journey.
- [ ] After reconnecting, a second member of the organization sees one draft, with `Bin X7` matched to SKU and 3,846 for SHH-9574. A member of another organization does not see it. Seen on screen in the journey.
- [ ] The reply to begin, to a piece, to finish, to a match and to an edit is lost in turn, and the browser restarts after each. There is still one draft, and each choice is recorded once. Proved by the journey.
- [ ] A begin that arrives after its upload finished, was discarded or expired answers for that first upload and starts no other. The same key with another file head is refused. Proved by the catalog host's tests on a migrated database.
- [ ] Choices arrive in the order they were made, and a choice that depends on an unresolved one waits. Proved by property tests of the delivery rules and by the worker's tests.
- [ ] Undo of a choice that was never sent sends nothing, and Redo restores it, also after a restart. Proved by the worker's tests.
- [ ] Undo of a choice whose outcome is unknown ends in one of two ways: the choice was recorded and the shared history takes it back, or it is cancelled and a late copy of it is refused. Both orders of arrival are proved by the domain's tests and repeated by the journey.
- [ ] A member who became a viewer sends nothing more. The draft is read-only within the permission window. The pause is still there after a reload and in a second tab. After edit permission returns, nothing is sent until the person chooses to resume. Seen on screen in the journey.
- [ ] A confirmed removal clears that membership's file, choices, delivery records and copied inventory in all tabs, and leaves another membership's. An expired session or an unanswered check only locks. Proved by the journey.
- [ ] When another account signs in or another organization becomes active, no draft work is sent under it. Proved by route tests and the journey.
- [ ] A choice the server refuses is shown with its reason, and a late copy of it cannot land after the device gave it up. When a colleague confirmed first, the stored Result is shown with the local choices it does not include. Seen on screen in the journey.
- [ ] While a choice of this device is waiting, uncertain or refused, Confirm on this device is blocked and says why. Seen on screen in the journey.
- [ ] The online review compares with the inventory as it is then. With SHH-9574 changed to $13.45 after the file was chosen, the review shows $12.33 and $13.45 before Confirm. Seen on screen in the journey.
- [ ] Reconnecting, retrying and resuming send no Confirm. The stored items are unchanged until the press, and the journey counts one Confirm request after it.
- [ ] `bun run beep app journey offline-import-draft`, `inventory-comparison-feed` and `import-sample` still pass, the first still counting any upload or edit request as unexpected.
- [ ] The lost-reply, late-arrival and ownership drills pass at least 20 runs back to back on one unchanged revision. The [run count](../../explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date.md) replaces any wait for days.

## Open, Benjamin's

**When does the device let go of its copy of a shared draft?** A browser holds one offline draft for each membership. Today it goes only when offline access is turned off, at sign-out or after a confirmed removal, so a second file cannot be started while the first is there. No recorded decision answers this. The rest of the plan does not depend on it: until it is answered the copy stays, as today.

| Option | What happens to the person's data |
| --- | --- |
| After the import is confirmed and its stored Result was read here (recommended) | The draft stays available offline while it is open. Choices the Result does not include are listed before the copy goes. A second file waits until then |
| As soon as the server has accepted every choice | The next file can be chosen at once. The shared draft can then be opened only online |
| When the person removes it | Nothing goes by itself. The person has one more thing to do before each new file |

## Decisions

Benjamin chose:

- [The draft is shared after reauthorization](../../decisions/2026-12-21-offline-draft-sharing.md) and [Confirm waits for a fresh check and a press](../../decisions/2026-12-21-offline-import-scope.md).
- [Undo cancels unsent work and reconciles an uncertain send](../../decisions/2026-12-21-offline-undo.md).
- [A viewer keeps a read-only draft and resumes explicitly](../../decisions/2026-12-21-offline-role-change.md), [removal clears one membership](../../decisions/2026-12-21-offline-membership-removal.md) and [the permission window](../../decisions/2026-12-21-offline-permission-window.md).
- [One transaction path in the browser](../../explorations/local-first-import/decisions/2026-12-21-local-writers.md).

The agent chose these under his delegation, and he [confirmed them with the brief](../../explorations/local-first-import/decisions/2026-12-21-brief-confirmed.md):

- [Bind uploads and resolve uncertain delivery](../../explorations/local-first-import/decisions/2026-12-21-delivery-order.md).
- [One owner worker](../../explorations/local-first-import/decisions/2026-12-21-worker-ownership.md) and [the offline entry](../../explorations/local-first-import/decisions/2026-12-21-offline-entry.md).
- [A failed save blocks sharing and Confirm](../../decisions/2026-12-21-offline-save-failures.md) and [five provisional outcomes](../../decisions/2026-12-21-offline-provisional-review.md).

In force for the whole repository: [no deployments until further notice](../../decisions/2026-12-24-no-deployments-until-further-notice.md).
