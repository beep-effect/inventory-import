---
type: Decision
title: "A directory change is held for an organization's admin to confirm"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "Held for an admin"
  - "Directory sends commands"
  - "Close provisioning"
recommended: "Held for an admin"
answer: "Held for an admin"
supersedes:
  - "goals/better-auth-api/decisions/2026-12-10-directory-handoff-role-grant-stays-ours#the named directory-actor role write beside relinkRemoved"
  - "decisions/2026-12-05-a-reactivated-person-returns-with-the-directorys-current-grant#reactivation links the same membership again"
  - "explorations/better-auth/decisions/2026-12-04-preserve-other-organization-sessions#Prairie access is refused as soon as the directory deactivates"
---

Asked as move 6's third slice (`MemberRows` writing the member rows) was designed.

**Question:** The SCIM directory removes, restores and grants the viewer role today by writing member rows itself, as
`mem_directory`, a member row with no account (`DirectoryHandoff`: `closeMembership` through `PeopleStore`,
`relinkRemoved`, `grantDirectoryViewer`). Once people are the model's facts, `mem_directory` is no member of the model
([every member of the model has an account](2026-12-15-every-member-of-the-model-has-an-account.md)),
`closeMembership` breaks when the People page stops using `PeopleStore`, and `relinkRemoved` gives back access the
record says was removed. How does a directory change reach the model?

**Answer:** I chose that it is held for an admin; the agent recommended the same.

- A directory change (a deactivation, a reactivation, the viewer grant) is held and shown to the organization's
  admins. An admin confirms it as their own act: the command is that admin's, and the Activity line names them.
- Until an admin confirms, the person's membership and role are what the record says: a person the directory
  deactivates keeps their access there until then
  ([preserve other organization sessions](../../better-auth/decisions/2026-12-04-preserve-other-organization-sessions.md)).
  Benjamin confirmed the three parts this replaces
  ([a held directory change replaces three decisions in part](2026-12-16-a-held-directory-change-replaces-three-decisions-in-part.md)).
- The member rows keep one writer, `MemberRows`. `DirectoryHandoff.relinkRemoved` goes, and so does the named
  directory-actor role write
  ([directory handoff role grant stays ours](../../../goals/better-auth-api/decisions/2026-12-10-directory-handoff-role-grant-stays-ours.md)).
- A reactivated person comes back as a new member, under a new member id
  ([a removed person can be added again](../../../decisions/2026-12-15-a-removed-person-can-be-added-again.md)), with
  the role the directory grants now
  ([a reactivated person returns with the directory's current grant](../../../decisions/2026-12-05-a-reactivated-person-returns-with-the-directorys-current-grant.md)).
- It blocks the People screen slice of move 6: the pull request that moves the People page onto the model builds the
  held changes and removes `DirectoryHandoff.relinkRemoved`. Nothing of it is built before then.

**Why:**
- No answered rule of who may act is reopened: every command has a member who pressed it, and the rows have one
  writer.
- Rejected, the directory sends the model's commands as a sender that is no member: changes would land at once, but
  it replaces [every member of the model has an account](2026-12-15-every-member-of-the-model-has-an-account.md) and
  [a command no one pressed acts as the presser or no one](../../../decisions/2026-12-15-a-command-no-one-pressed-acts-as-the-presser-or-no-one.md),
  and every proof gains a fourth sender.
- Rejected, directory provisioning closes when the People page moves: nothing to build, but staging's SCIM trial stops.
