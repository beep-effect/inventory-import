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
    and its "Added a person" line, or adopts a row stored under the same id with no line. A stored row is adopted only
    when it was never removed and has no account or the account added; one linked to another account, or removed (a
    removed member's id is never used again), stops the write, by
    [an add adopts a stored row only when unlinked or the same account](../../../decisions/2026-12-16-an-add-adopts-a-stored-row-only-when-unlinked-or-the-same-account.md),
    which narrows [a stored member row is adopted with no new line](../../../decisions/2026-12-16-a-stored-member-row-is-adopted-with-no-new-line.md).
    A change of role writes its
    line, naming the person as they are called now and the roles the event names, and the role; a removal writes its
    line, naming the row's own name, and keeps the row unlinked and dated. Every change the record holds writes its
    line. A change for a member with no row, an admin who acted with no row, and a batch D1 refuses stop the write.
    The fifth `auth-table-writes` exception names it, the adopting update included.
  - The catalog's marker condition and key moved to `@beep/d1/ProjectionMarker` (with `markerOf`, the marker read
    first). The code both contexts' projections share is split by the kernel's test, by
    [the projections' shared code splits by the kernel test](../../../explorations/alchemy-domain/decisions/2026-12-16-the-projections-shared-code-splits-by-the-kernel-test.md):
    `WritePlace` stays in `@inventory/kernel/EventPlace` and `storageInBackground` in `@inventory/kernel/Storage`;
    `nameUuidOf` moves to the foundation package `@beep/text` (`@beep/text/NameUuid`); `WriteMark` goes back to
    catalog-domain (`Item/values/WritePlace.value.ts`), and access keeps its own mark, `MemberRowsMark`.
  - The accounts seed links a member only while it is not removed (`AND removedAt IS NULL`).
  - Fails without it: `MemberRows.slow.test.ts` on D1, with the marker taken out a change of role handed again after
    a later change sets the earlier role again, and a join handed again after the member's removal links the removed
    account again; it also checks the "Changed a role" line's names after a rename, adoption of a seeded row and of a
    seeded founder, a never-linked row adopted and a removed row refused, and a batch refused whole for a member id
    another organization holds or an account held twice. `MemberRows.test.ts` runs the marker's two cases, adoption,
    a removed row and a missing row on the twin.
  - Known gap, decided and not built here: the model lets one member id join two organizations, which D1's
    `member.id` refuses; the twin keys a row under its organization and does not. By
    [the add mints the member id or refuses one stored elsewhere](../../../decisions/2026-12-16-the-add-mints-the-member-id-or-refuses-one-stored-elsewhere.md),
    the add's handler closes it in slices 4 and 5: it mints the member id on the server, or refuses an id stored in
    another organization. No model change and no migration. "In another organization" is the agent's reading of
    the answer "refuses one already stored", so production's people keep their stored ids in their own organization;
    Benjamin is asked to confirm it.
  - Known gap: which stored row is adopted is judged on the read before the batch, not in it. A row that Better
    Auth's member routes or the directory's handoff (`relinkRemoved`) link to an account between that read and the
    batch is adopted all the same and its account overwritten, until the hosted slices close those writers.
  - Proofs cover what must never happen; the stories and the slow test, that each valid write is made.
- Left to later slices: wiring `MemberRows` into the access host, the organization's mirror on the PostgreSQL stage,
  the after-hooks' people lines retired, the People screen and the directory changes held for an admin
  ([a directory change is held for an admin](../../../explorations/alchemy-domain/decisions/2026-12-16-a-directory-change-is-held-for-an-admin.md);
  the three parts of answered decisions it replaces were
  [confirmed](../../../explorations/alchemy-domain/decisions/2026-12-16-a-held-directory-change-replaces-three-decisions-in-part.md)),
  and production's people turned into facts.
