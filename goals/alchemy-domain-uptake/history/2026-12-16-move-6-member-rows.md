---
type: History
title: "Move 6, slice 3: MemberRows writes the member rows, the organization's anchor and the people lines"
description: The projection MemberRows over the organization's events, its port, its memory twin and its D1 adapter with a marker table, not yet wired into a host.
---

# Move 6, slice 3: MemberRows writes the member rows, the organization's anchor and the people lines

- **access-11** and **tests-36** in part. Not run locally: compute relief; hosted CI is the check. No path count was
  read, no mutant was run and the lock's two new rule texts were written by hand: the mutants' trial results in
  `mutants/mutants.json` are predictions, and the lock is checked by the first Verify run in CI.
  - The events carry what the rows need, by [MemberRows reads the organization's events](../../../explorations/alchemy-domain/decisions/2026-12-16-member-rows-reads-the-organizations-events.md):
    `JoinCounted` gains `userId`, `OrganizationFounded` gains `founder` and `account`. Two transitions hold them:
    `TheCountedJoinNamesTheAccountClaimed` on `AddingMember` and `TheFoundingNamesItsFounder` on `Founding`, with
    three mutants.
  - `packages/access/domain/src/People/`: `MemberRows` (a projection keyed by `Organization`, on `OrganizationFounded`,
    `JoinCounted`, `RoleChangeCounted` and `LeaveCounted`, one write per event, version 1), its port `MemberRowStore`,
    its value `MemberRowWrite` (one case per event, with `lineIdOf`), and its memory twin, which the stories and Verify
    run behind the model.
  - `packages/access/host`: `MemberRowStoreD1`, one D1 batch per event under the marker of `accessProjectionMarker` (a
    new table and migration), the marker read first so an event already written reads and writes nothing more: a
    founding writes the organization and its first admin (a stored one adopted) and no line; a join writes the row
    and its "Added a person" line, or adopts a row stored under the same id with no line; a change of role writes its
    line, naming the person as they are called now and the roles the event names, and the role; a removal writes its
    line, naming the row's own name, and keeps the row unlinked and dated. Every change the record holds writes its
    line. A change for a member with no row, an admin who acted with no row, and a batch D1 refuses stop the write.
    The fifth `auth-table-writes` exception names it, the adopting update included.
  - The catalog's marker condition and key moved to `@beep/d1/ProjectionMarker` (with `markerOf`, the marker read
    first), and the write place, the mark and the name-based id to `@inventory/kernel/EventPlace`, shared by both
    contexts; where they live is Benjamin's to confirm against the two 2026-12-01 architecture decisions.
  - The accounts seed links a member only while it is not removed (`AND removedAt IS NULL`).
  - Fails without it: `MemberRows.slow.test.ts` on D1, with the marker taken out a change of role handed again after
    a later change sets the earlier role again, and a join handed again after the member's removal links the removed
    account again; it also checks the "Changed a role" line's names after a rename, adoption of a seeded row and of a
    seeded founder, and a batch refused whole for a member id another organization holds or an account held twice.
    `MemberRows.test.ts` runs the marker's two cases, adoption and a missing row on the twin.
  - Known gap: the model lets one member id join two organizations, which D1's `member.id` refuses; the twin keys a
    row under its organization and does not. The add's handler (slices 4 and 5) must refuse, or mint, a member id
    stored in any organization.
  - Proofs cover what must never happen; the stories and the slow test, that each valid write is made.
- Left to later slices: wiring `MemberRows` into the access host, the organization's mirror on the PostgreSQL stage,
  the after-hooks' people lines retired, the People screen and the directory changes held for an admin, and
  production's people turned into facts.
