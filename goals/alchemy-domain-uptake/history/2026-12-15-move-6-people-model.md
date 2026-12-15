---
type: History
title: "Move 6, slice 1: the people model in memory"
description: The access model's organizations and members as aggregates, the founding, the change of a role and the removal as decisions, in memory, and what is left to later slices.
---

# Move 6, slice 1: the people model in memory

- **access-06**, **access-08**, **access-09** and **access-23** in part, **access-16** and **access-18** `doing`. Not
  run locally: compute relief; hosted CI is the check. No path count was read and no mutant was run: the mutants'
  trial results in `mutants/mutants.json` are predictions.
  - `packages/access/domain/src/Actor/`: the member actor (`Actor`, `CurrentActor`; ids, role, an agent's run, and
    `operator` as `None`, `Impersonating` or `Named`), the operator (`Operator`, `CurrentOperator`; the operator's own
    account), `Session` and `AdminSession` (middleware), `NotAnOperator`.
  - `Organization` (`Unfounded | Founded`, with its count of admins and the invariant `AnOrganizationKeepsAnAdmin`) and
    `Member` (`Absent | In | Removed`, keyed `<organizationId>/<memberId>`), their events holding ids and roles only:
    `OrganizationFounded`, `RoleChangeCounted`, `LeaveCounted`, `MemberJoined`, `RoleChanged`, `MemberRemoved`.
  - The decisions `Founding` (`FoundOrganization`, by an operator), `ChangingRole` (`ChangeRole`) and `RemovingMember`
    (`RemoveMember`), each check with its rule; `NotPermitted` (with the role the refusing check read),
    `OperatorNotPermitted`, `PersonNotFound` and `LastAdmin` as rejections, `AlreadyFounded` and
    `FounderIsTheOperator` on the founding.
  - `Access` (the model), `AccessMemberApi` (`ChangeRole`, `RemoveMember`) and `AccessAdminApi`
    (`FoundOrganization`), declared and not served.
  - Fails without it: `Founding.story.test.ts` and `Members.story.test.ts` (each act taken and each refusal);
    `Founding.prove.test.ts`, `ChangingRole.prove.test.ts`, `RemovingMember.prove.test.ts` (every rule of each decision
    and of the aggregates it reads proved, under the new `prove` task); `AccessApis.api.test.ts`;
    `AccessEvents.test.ts` (no event field is a person's name or email).
  - Proofs cover what must never happen; the stories, that each valid act is taken.
- Left to later slices: `MemberEmail` and `AddMember` (the founding then reads the founder's email claim too); the
  model's count rules, Verify and the lock; `MemberRows`; the host, the screens and hosting; the contract's
  `People.rejection.ts` (access-23's other half); the People handlers, `LastAdmin.rules.ts` and `PeopleStore`, which
  stay as they are.
- Answered by Benjamin on 2026-12-15, and what each made of this slice:
  - [A second founding is refused](../../../explorations/alchemy-domain/decisions/2026-12-15-a-second-founding-is-refused.md):
    `AlreadyFounded` (409) with the rule `AnOrganizationIsFoundedOnce`, as built. `Founding.story.test.ts` now tells
    it: an organization founded already, a first admin who is a member already, and the same command pressed twice
    answered as the first with nothing more recorded.
  - [The operator does not found with their own account](../../../explorations/alchemy-domain/decisions/2026-12-15-the-operator-does-not-found-with-their-own-account.md):
    `FounderIsTheOperator` (403, as `OperatorNotPermitted` and `NotAnOperator` are), asked before the record is read,
    with the rule `TheFounderIsNotTheOperator`, a story and the mutant `found-operator`.
  - [A founded organization's slug is derived from its id](../../../explorations/alchemy-domain/decisions/2026-12-15-a-founded-organizations-slug-is-derived-from-its-id.md):
    nothing in the model holds a slug and `FoundOrganization` takes none. `MemberRows`, a later slice, derives Better
    Auth's slug from the organization's id when it writes the organization's row.
  - [A stale admin reads the record's role](../../../explorations/alchemy-domain/decisions/2026-12-15-a-stale-admin-reads-the-records-role.md):
    the refusal of a sender the record no longer holds as an admin is `NotPermitted` with `held`, the role the record
    holds now (`none` for a removed sender). `Members.story.test.ts` tells it for a demoted and for a removed sender.
    The sentence is the screen slice's; no word of it is written here.
- Still open for Benjamin, not built: the words for an admin's agent.
- Decided by the rule, for him to overrule: two admins demoting each other at once refuse the second `NotPermitted`
  (the record now holds them as an editor), not `LastAdmin`; the people commands carry no `seen` mark, each naming its
  whole outcome.

## Items of move 6 closed without building

His answers of 2026-12-15 and earlier closed these, each with its decision beside the item in
[INVENTORY.md](../INVENTORY.md): `host-28`, `host-29`, `host-30`, `tests-33`, `tests-34`, `access-19`, `access-21`,
`access-12`, `web-39` and `access-20`. Closed in part: `ops-02` (the shred), `access-18` and `web-40` (erasure),
`access-14` (the cursor) and `access-15` (part 3).
