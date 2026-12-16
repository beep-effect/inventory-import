---
type: History
title: "Move 6, slice 2: the add of a person and the account's claim, in memory"
description: AddMember as a decision over the organization, the member, the sender and the account's claim, in memory; the founder's claim, the release on removal, the count rules, Verify and its lock, with stories, proofs and mutants.
---

# Move 6, slice 2: the add of a person and the account's claim, in memory

Slice 1, the people model in memory, is in [its notes](2026-12-15-move-6-people-model.md).

- **access-07** (the model half), **access-16** (the add's stories) and **access-23** (the add's half) in part. Not
  run locally: compute relief; hosted CI is the check. No path count was read and no mutant was run: the new mutants'
  `expect`, `trialRules` and `trialStories` in `mutants/mutants.json` are predictions.
  - `Organization/events/JoinCounted.event.ts`: `JoinCounted { memberId, role, by }`, one admin more when the person
    added is an admin; listed on `Organization`. Its evolve adds `(role === "admin" ? 1 : 0)`, written out as
    `RoleChangeCounted`'s is, so it is not a copy of `LeaveCounted`'s with one sign changed.
  - `People/commands/AddMember.command.ts`: `AddMember { organizationId, memberId, by, userId, role }` under the
    `Session` middleware, recording `MemberJoined`, `JoinCounted` and `AccountClaimed` (the claim, below); its own
    refusals `AlreadyMember { memberId, role }` (409: the account is in under this id with another role, named with the
    role they hold), `MemberIdTaken` (409: the id names another account or a member removed) and `AddedUnderAnotherId
    { memberId }` (below), beside slice 1's `NotPermitted`, `OperatorNotPermitted` and `PersonNotFound`. The same add
    sent again, with the role the member holds, records nothing.
  - `People/AddingMember.decision.ts` and `.transition.ts`: the decision reads the organization, the member, the
    sender, as `ChangingRole` does, and the account's claim, with ten rules: no operator, no agent, only an admin in
    the record (the three shared constructors of `Acting.transition.ts`), only a founded organization, only a member id
    no one joined under, the member in with the account and role asked, a joined member in the organization and id
    asked, the count of admins following the role, and the two of the claim below. `Prove` checks a decision's rules
    only on a step that records (`node_modules/@alchemy.run/domain/src/Prove/internal/Paths.ts:550`), so the adds that record nothing (the same
    add again, another account under the id, the same account under another role) are held by stories alone.
  - `People/Membership.rejection.ts`: `openRecords` split, its sender half now `openSender`; `openAdding` opens the
    add with `openSession` and `openSender`, so the add refuses in the order a change of role and a removal do.
  - `AccessServer.api.ts`: `AccessServerApi` serves `AddMember` alone, declared and not served. The member's and the
    operator's Apis are unchanged.
  - Fails without it: `Adding.story.test.ts` (an editor and an admin added and counted, the same add and an admin
    adding themselves record nothing, `AlreadyMember` naming the member and the held role, `MemberIdTaken` for
    another account's id and a removed member's id, an unfounded organization);
    `Members.story.test.ts`, whose refusal stories now send the add too (an operator of either kind, an editor, an
    agent, a sender naming another member, a stale editor's session, a removed sender, another organization);
    `AddingMember.prove.test.ts` (each of the ten rules and the aggregates' four proved, no failure in the report);
    `AccessApis.api.test.ts` (the server's Api serves the add alone, and the three Apis serve every command once);
    sixteen mutants of the add, and the claim's ten below.
  - Proofs cover what must never happen; the stories, that each valid act is taken.
- The claim, after his answers of 2026-12-15 ([a member's claim is keyed by the account](../../../explorations/alchemy-domain/decisions/2026-12-15-a-members-claim-is-keyed-by-the-account.md),
  [a removed person can be added again](../../../decisions/2026-12-15-a-removed-person-can-be-added-again.md),
  [an organization counts its admins only](../../../explorations/alchemy-domain/decisions/2026-12-15-an-organization-counts-its-admins-only.md),
  [the seed adds people as each organization's first admin](../../../explorations/alchemy-domain/decisions/2026-12-15-the-seed-adds-people-as-each-organizations-first-admin.md)).
  **access-07**, **access-10**, **access-16** and **access-23** in part. Not run locally either: no proof, no Verify,
  no mutant and no test ran; the lock was written by hand from the rules' text, and every verdict, path count and
  assumption is CI's to print.
  - `MemberAccount/`: the aggregate `MemberAccount`, one instance per account in an organization, id
    `<organizationId>/<userId>`, state `Free | Held { memberId }`, events `AccountClaimed { memberId }` and
    `AccountReleased { memberId }`, and the transition `AClaimChangesHolderOnlyThroughFree`. The model holds no email.
  - `AddingMember` reads the claim. An account held under another member id is refused `AddedUnderAnotherId
    { memberId }` (409, naming the member who holds it); an accepted add records `AccountClaimed` beside
    `MemberJoined` and `JoinCounted`. Two new rules: `AnAccountJoinsAnOrganizationOnce` and
    `AJoinedMemberHoldsTheAccountsClaim`; ten in all.
  - `Founding` reads the founder's claim and records `AccountClaimed`; a claim held already is refused `AlreadyFounded`,
    as a founder who is a member already is. New rule: `TheFounderHoldsTheirAccountsClaim`; five in all.
  - `RemoveMember` carries the account (`userId`). A removal naming another account than the member's is
    `PersonNotFound`; the claim is released only when this member holds it. A person removed is added again under a
    new member id, and their account is claimed again. New rules: `TheAccountNamedIsTheMembers`,
    `TheRemovedMembersAccountIsFree`, `AClaimOfAnotherMemberStaysHeld`; nine in all.
  - `Access.rules.ts` and `Access.model.ts`: the relation `AMemberWhoIsInIsCounted` (an admin who is in counts in a
    founded organization); the model invariants `TheCountsAreTheMembers` (admins only, by his answer) and
    `TheClaimsAreTheMembers`; the `sometimes` rules `AnOrganizationCanBeFounded`, `APersonCanBeAdded`,
    `ARoleCanBeChanged`, `AMemberCanBeRemoved`.
  - `test/Access.verify.test.ts` and `test/Access.lock.json` (41 rules: 35 of a kind a proof covers, read from the
    lock as `require.proved`; 2 model invariants; 4 `sometimes`), the package's `verify` script and turbo task, and the
    vitest `verify` project. The relation's proof is not known: trial 10 found it checked, not proved, across
    `ChangeRole` on an earlier commit; if CI says so again, the rule is the one to move, which is his.
  - Stories: the add, the founding and the removal now assert the claim; new stories for an add under a new id of a
    held account, two admins adding one account at once, a person removed added again, one account in two
    organizations, a founding whose account is claimed already, the founder adding themselves as they stand, and a
    removal naming another account, an admin told who holds an account who sends again after the holder was removed
    (refused `MemberIdTaken`, then joined under a fresh id), and a removal that leaves a claim another member holds as
    it is. Proofs name the new rules. Ten new mutants, predicted, not run
    (`mutants/README.md`, "The account's claim").
  - Proofs cover what must never happen; the stories, that each valid act is taken; the two model invariants are
    searched, never proved, and the `sometimes` rules only reached.
- Left out of this slice: the seed's adds as each organization's first admin (its own slice, by his answer); the
  handler of `POST /people` that finds the account and sends `AddMember`; `MemberRows`; any host; and the screen's
  `RemoveMember`, which must send the member's `userId` that `PeopleRow` and `Person` do not carry today: the People
  list must carry it (access-13), or the removal goes through the site, a choice to ask before the screen is built.
- Left as the design had it, changed on reading:
  - No `reply` on `AddMember`. The handler knows the member id and role it sent and the account it found, and a reply
    can be added when the add's handler needs one, with no event changed.
  - `AlreadyMember` names the member and the role, as access-23 has it; an account held under another id is the
    separate `AddedUnderAnotherId { memberId }`.
  - The refusals the add shares with the change of a role and the removal are steps of the existing stories in
    `Members.story.test.ts`, not copies of them.
  - `AlreadyMember` is a 409 at `Warn`, as the repository's rule for a 409 asks.
- The same add sent again under the member's own id and role records nothing, as the add answers today (the person
  as they stand, nothing added twice).
- Decided by the rule, for him to overrule, each its own decision file (`explorations/alchemy-domain/DECISIONS.md` is
  frozen): [two admins adding one account](../../../explorations/alchemy-domain/decisions/2026-12-15-two-admins-adding-one-account-settle-on-the-first.md)
  and [a removal and an add of one account](../../../explorations/alchemy-domain/decisions/2026-12-15-a-removal-and-an-add-of-one-account-are-each-answered-as-the-record-stands.md):
  - Two admins add one account at once. The rule ("a press from a screen that is behind is never silently dropped or
    applied, it is held and shown") gives: the first add is taken; the second, under its own member id, is refused
    `AddedUnderAnotherId` naming the member who holds the account, and sent again under that id it is answered as the
    member stands, or refused `AlreadyMember` with the role they hold. Built in `AddingMember` (the claim's read) and
    told by the story "two admins add one account at once".
  - A removal and an add of the same account meet. The removal releases the claim only for the member it removes; an
    add that lands first under a new id is refused while the claim is held, and one that lands after joins under its
    own id. An add sent again under the removed member's id, as `AddedUnderAnotherId` told it, is refused
    `MemberIdTaken`, and the add under a fresh id joins. Neither is dropped: each is answered as the record stands.
    Built in `RemovingMember` and `AddingMember`; told by the story "an admin told who holds an account sends again
    under that id after the holder was removed".
