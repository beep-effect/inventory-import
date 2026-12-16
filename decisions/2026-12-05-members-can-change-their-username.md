---
type: Decision
title: "Members can change their sign-in username"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep the first claim"
  - "Allow a change"
recommended: "Keep the first claim"
answer: "Allow a change"
decides: goals/better-auth-plugins#6
---

# Members can change their sign-in username

**Question.** After a member claims a sign-in username, can they replace it in account settings?

**Answer.** Benjamin chose to allow changes and specified Alchemy's unique-value aggregate pattern. A signed-in member can replace their username from account settings. The old name becomes available when the change succeeds. Their account ID, email address and display name stay the same. [Alchemy's username aggregate](https://alchemy.run/domain/unique-values/#make-the-username-an-aggregate)

**Rationale.** Each [normalized username](2026-12-05-usernames-follow-better-auths-validation.md) has one aggregate that records who owns it across Inventory. Changing a name must claim the available replacement and release the member's previous name together. A rejected change leaves the previous name usable. [Member-managed sign-in names](2026-12-05-members-claim-their-own-sign-in-usernames.md)

**Reversal.** A later decision can change the ownership or replacement policy.
