---
type: Decision
title: "The invitation-delivery credit is withdrawn when Better Auth's invitation routes close"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: goals/better-auth-plugins#7
options:
  - "Withdraw the credit"
  - "Keep invitations on the trial"
  - "Leave the record as it is"
recommended: "Withdraw the credit"
answer: "Withdraw the credit"
---

Asked as move 6 of `goals/alchemy-domain-uptake` closed Better Auth's routes that write a member or an invitation.

**Question:** Once people are the model's facts, only the model writes members, so the plugin's routes that write a
member or an invitation close on every stage
([MemberRows writes the member, its line and the anchor](../../../explorations/alchemy-domain/decisions/2026-12-15-member-rows-writes-the-member-its-line-and-the-anchor.md)).
An invitation then answers 404 and sends no mail, which removes the proof step 7 credits as done, "invitation
delivery". No screen of the app sends invitations. What becomes of that credit?

**Answer:** I chose to withdraw the credit; the agent recommended the same.

- Step 7's row says the invitation-delivery proof was withdrawn and why.
- The slow test and the trial command prove the route is closed instead: an invitation answers 404 and no mail is
  sent.
- An invitation sent before the routes closed can no longer be accepted.

**Why:**
- Better Auth never writes an invitation again, so delivery cannot be proven and should not stay credited.
- Rejected, the invitation routes stay open on the auth trial stages only: step 7 keeps its proof, but those stages
  get a second writer of people beside the model.
- Rejected, the record left as it is: the plan would credit a proof that no longer runs.
