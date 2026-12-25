---
type: Decision
title: "The client stores and the private store are a bucket each, with no Worker in front"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
decides: goals/agent-threads#10
options:
  - "A bucket for each owner, now"
  - "Wait until deployments resume"
  - "Allow one deployment for this"
recommended: "A bucket for each owner, now"
answer: "A bucket for each owner, now"
supersedes:
  - "explorations/agent-metrics/decisions/2026-12-03-an-ingest-worker-is-the-way-in#the client stores and the private store"
reversal: "Put a Worker in front of each bucket once deployments resume; no file moves."
---

# The client stores and the private store are a bucket each, with no Worker in front

**Question.** Deployments are paused. How are the client stores and the private store created?

**Answer.** I chose; the agent recommended the same. Each is a bucket of its own, made through Cloudflare's account API,
with a token that reaches that bucket alone and a lock that refuses to overwrite or delete the raw files. Nothing is
deployed, and [the pause](../../../decisions/2026-12-24-no-deployments-until-further-notice.md) stays as it is. I was told
that the pause does not say whether a new bucket is allowed, and this answer allows these.

**Rationale.** These threads would otherwise exist on one machine until the pause ends. In December I put a Worker in
front because a bucket's token can overwrite and delete, and because a sender could name itself. The lock answers the
first, and these stores have one sender, me. The threads are
[encrypted on the machine](2026-12-24-client-and-private-stores-are-encrypted-on-the-machine.md), so the token alone
reads nothing. My own store keeps its Worker.

**Rejected.** Waiting until deployments resume (this machine would hold the only copy). One deployment for this (each
later client would need another).

**Not settled.** An erase in a locked bucket. The lock has to be lifted for it and put back, and how is decided with the
step that builds these stores.
