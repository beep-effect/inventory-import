---
type: Decision
title: "A member's claim is keyed by the account, not the email"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "The account"
  - "The email"
recommended: "The account"
answer: "The account"
---

Asked as move 6's second slice (the member claim and `AddMember`) was designed.

**Question:** The signed brief ([BRIEF.md](../BRIEF.md), under decision 20) adds a `MemberEmail` claim to `AddMember`,
the claim that stops one person joining an organization twice, and the uptake inventory sketches it keyed by the email
an admin types ([access-07](../../../goals/alchemy-domain-uptake/INVENTORY.md), `<organizationId>:<email>`). Reading
the code turned up three facts against that key. Is the claim keyed by the account or by the email?

**Answer:** I chose the account; the agent recommended the same. The claim is the aggregate `MemberAccount`, one
instance at `<organizationId>/<userId>`. The model holds no email anywhere. The site's handler still turns the typed
email into the account's `userId` before it sends `AddMember`, and `RemoveMember` carries the account's id so the
removal frees the claim.

**Why:**
- An email is a `Redacted` by type
  ([2026-12-03](../../ideal-architecture/decisions/2026-12-03-secrets-and-emails-are-redacted-by-type-names-and-rows-stay-clear.md)).
  A key built from it reads `<redacted>` for every person, and a plain email in a command and a stream id goes against
  that answer.
- An account's email can change in Better Auth (`changeEmail` is on). A claim keyed by the old address would stay held,
  refuse whoever later signs up with it, and need an address the screen no longer has to be released.
- Today's uniqueness is already one row for each organization and account (`member_organizationId_userId_uidx`), so the
  model keeps the rule the stored rows keep.
- Rejected, the email: the claim would follow the address typed, not the person, for the three reasons above.
