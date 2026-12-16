---
type: Decision
title: "Each machine holds its own write token for the inventory team"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "One write token per machine"
  - "One write token shared by all machines"
  - "DankStation writes, the others read"
recommended: "One write token per machine"
answer: "One write token per machine"
---

Question: the cache Worker's team `inventory` has three principals: `ci-pr` reads, `ci-main` and `dankstation`
write. The other T3 Code machines hold no token. Who may write to the cache across machines?

Answer: one write token per machine. Each machine gets its own principal on the team, as beep-effect's own team
has `dankstation` and `beep-worker`. "I chose; the agent recommended the same."

Rationale: a result made on any machine is replayed by the others and by a pull request's CI, which is what the
[request](../CAPTURE.md) asks for, and one machine's token can be revoked or rotated without touching the rest.
What keeps a machine's result honest is unchanged from
[the workstation's write token](../../ideal-architecture/DECISIONS.md): strict `envMode`, and CI's one
forced run of the check job's tasks ([the merge group's](../../ci-sharding/decisions/2026-12-05-the-merge-group-forces-and-writes.md), by the ci-plan goal). Rejected: one `agents` token shared by every machine, because revoking
one machine rotates all of them; DankStation alone writing while the others read, because their results would never
be shared.

Reverse: make a machine's principal `read` in beep-effect's `cachePolicy` and rotate its token; its runs then
replay and publish nothing.
