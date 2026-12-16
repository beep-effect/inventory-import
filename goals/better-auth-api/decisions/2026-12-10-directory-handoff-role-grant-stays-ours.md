---
type: Decision
title: "DirectoryHandoff keeps a named directory-actor role write beside relinkRemoved"
date: 2026-12-10
state: answered
chose: orchestrator
asked: delegated
options:
  - "Keep PeopleStore.setRole strictly on api.updateMemberRole with acting headers and give DirectoryHandoff a named directory-actor write"
  - "Allow a headerless fallback inside PeopleStore.setRole when acting headers are absent"
  - "Give mem_directory a real user account and mint a short-lived session during applyDirectoryIntent"
recommended: "Keep PeopleStore.setRole strictly on api.updateMemberRole with acting headers and give DirectoryHandoff a named directory-actor write"
answer: "Keep PeopleStore.setRole strictly on api.updateMemberRole with acting headers and give DirectoryHandoff a named directory-actor write"
decides: goals/better-auth-api#4
governs:
  - packages/access/host/src/DirectoryHandoff.adapter.ts
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-16-a-directory-change-is-held-for-an-admin#the named directory-actor role write beside relinkRemoved"
---

# DirectoryHandoff keeps a named directory-actor role write beside relinkRemoved

**Question.** Moving `PeopleStore.setRole` onto Better Auth's `api.updateMemberRole` requires the acting person's
session headers (`requireHeaders: true` and `orgSessionMiddleware`) and a linked `user` row on the actor.
`DirectoryHandoff.openMembership` replays SCIM reactivation as `mem_directory`, which by invariant has
`connection.userId IS NULL` and no Better Auth session, while the split-store trial also keeps `member` in D1 until
steps 6/7 and 10/11. How should `PeopleStore.setRole` and `DirectoryHandoff.openMembership` handle that caller?

**Answer.** The orchestrator, to whom Benjamin delegated decisions while he is away, chose the recommendation: keep
`PeopleStore.setRole` strictly on `api.updateMemberRole` with acting-person headers (failing closed when they are
absent), and give `DirectoryHandoff.openMembership` a named directory-actor role write beside `relinkRemoved`, keeping
the last-admin guard and the `RoleChanged` activity write.

**Rationale.** This honors Benjamin's [2026-12-09 decision](2026-12-09-session-scoped-endpoints-get-the-acting-persons-headers.md)
against service sessions and preserves `mem_directory`'s `userId IS NULL` invariant without introducing a headerless
bypass inside `PeopleStore.setRole`. Moving directory writes onto Better Auth's adapter waits cleanly for steps 6/7
and single-store PostgreSQL in steps 10/11. Rejected: a headerless fallback inside `PeopleStore.setRole` (skips
`updateMemberRole` and `afterUpdateMemberRole` and collides with the split-store trial); creating a real user and
service session for `mem_directory` (breaks the `userId IS NULL` invariant and the service-session refusal).

**Reverse.** A new decision in step 7 or once directory writes run through Better Auth's adapter on a single store.
