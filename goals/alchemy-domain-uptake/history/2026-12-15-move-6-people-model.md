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
    `OperatorNotPermitted`, `PersonNotFound` and `LastAdmin` as rejections, `AlreadyFounded` on the founding.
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
- Open for Benjamin: what a second founding of the same organization answers. Held for now by the recommended answer,
  `AlreadyFounded` (409), with the rule `AnOrganizationIsFoundedOnce`; no story tells it yet. The other answer, the
  same answer again with nothing recorded, changes the decide and that rule.
- Open for Benjamin, not built: the organization's slug, whether a named operator may found with their own account,
  and the words for a sender the record no longer holds as an admin and for an admin's agent.
- Decided by the rule, for him to overrule: two admins demoting each other at once refuse the second `NotPermitted`
  (the record now holds them as an editor), not `LastAdmin`; the people commands carry no `seen` mark, each naming its
  whole outcome.
