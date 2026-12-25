---
type: Decision
title: "Who counts as a client is answered, and the list stays private"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
decides: goals/agent-threads
options:
  - "Every clear name and the unclear one"
  - "Only the clear names"
  - "Only the name a rules file calls a client"
recommended: "Every clear name and the unclear one"
answer: "Every clear name and the unclear one"
---

# Who counts as a client is answered, and the list stays private

**Question.** Which names count as clients, so that a thread that opens their files goes to their own store?

**Answer.** I chose; the agent recommended the same. Every name the agent found to be a client has a store of its own,
and so has one name that could be read either way. Smaller names that are unclear go to
[the private store](2026-12-24-a-thread-with-no-certain-owner-goes-to-private.md) until I name them.

The labels above are reworded, because the ones I was shown named the clients. The names, their folders and the counts I
saw are in private configuration on my machine, under `~/.config/agent-record/`. None of them enters this repository.

**Rationale.** A store kept apart can be merged into mine later. A client's thread that was learnt from in my store
cannot be unlearnt.

**Rejected.** The clear names alone, and the one name a rules file calls a client: both would have sent work that opened
somebody else's files to my store.
