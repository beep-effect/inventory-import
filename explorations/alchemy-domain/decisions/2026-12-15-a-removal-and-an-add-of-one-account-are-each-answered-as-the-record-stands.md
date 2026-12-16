---
type: Decision
title: "A removal and an add of one account meeting are each answered as the record stands"
date: 2026-12-15
state: answered
chose: orchestrator
asked: delegated
options:
  - "Each is answered as the record stands"
  - "The add waits for the removal"
recommended: "Each is answered as the record stands"
answer: "Each is answered as the record stands"
decides: goals/alchemy-domain-uptake#6
---

# A removal and an add of one account meeting are each answered as the record stands

**Question.** One admin removes a person while another adds the same account under a new member id. The removal
releases the account's claim ([a removed person can be added again](../../../decisions/2026-12-15-a-removed-person-can-be-added-again.md)).
What does the add get when the two meet?

**Answer.** Settled by Benjamin's standing rule (2026-11-22, "Keep it, stop asking me"): a press from a screen that is
behind is never silently dropped or applied, it is held and shown. The removal releases the claim only for the member
it removes. An add that lands before the release is refused `AddedUnderAnotherId`, naming the member who still holds
the account; one that lands after joins under its own id. An add sent again under the removed member's id is refused
`MemberIdTaken`. Nothing is dropped and nothing is applied without a word. Built in `RemovingMember` and
`AddingMember` (`packages/access/domain/src/People/commands/RemoveMember.command.ts`, `AddMember.command.ts`). His to
overrule.

**Rejected.** Making the add wait for the removal would hold a press with nothing shown to the admin who sent it, and
needs a lock across the two decisions the model does not have.
