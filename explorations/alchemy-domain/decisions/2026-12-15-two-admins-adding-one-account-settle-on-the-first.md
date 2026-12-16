---
type: Decision
title: "Two admins adding one account at once: the first is taken, the second is told who holds it"
date: 2026-12-15
state: answered
chose: orchestrator
asked: delegated
options:
  - "The first is taken, the second is told who holds it"
  - "The second is taken as the same add"
recommended: "The first is taken, the second is told who holds it"
answer: "The first is taken, the second is told who holds it"
decides: goals/alchemy-domain-uptake#6
---

# Two admins adding one account at once: the first is taken, the second is told who holds it

**Question.** Two admins of one organization add the same person at the same moment, each screen with a member id of
its own. The account's claim (`MemberAccount`, [keyed by the account](2026-12-15-a-members-claim-is-keyed-by-the-account.md))
lets one member hold it. What does the second add get?

**Answer.** Settled by Benjamin's standing rule (2026-11-22, "Keep it, stop asking me"): a press from a screen that is
behind is never silently dropped or applied, it is held and shown. The first add is taken. The second, under its own
member id, is refused `AddedUnderAnotherId`, naming the member who holds the account. Sent again under that id it is
answered as the member stands, or refused `AlreadyMember` with the role they hold. If the holder is removed before
it is sent again, the add under the holder's id is refused `MemberIdTaken` and an add under a fresh id joins. Built
in `AddingMember` (`packages/access/domain/src/People/commands/AddMember.command.ts`); told by the stories "two
admins add one account at once" and "an admin told who holds an account sends again under that id after the holder
was removed" in `packages/access/domain/test/Adding.story.test.ts`. His to overrule.

**Rejected.** Taking the second as the same add would apply a press from a screen that was behind without a word, and
could join the person under a role the second admin did not see chosen.
