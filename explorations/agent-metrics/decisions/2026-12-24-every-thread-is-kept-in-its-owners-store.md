---
type: Decision
title: "Every thread is kept, each in the store of its one owner"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "My repositories, no client sessions"
  - "Everything, in a private store"
  - "Only Inventory Import for now"
recommended: "My repositories, no client sessions"
answer: "No client sessions but we want this data to be federated so that this data could be used on the client level to improve their system."
supersedes:
  - "explorations/agent-metrics/decisions/2026-12-03-enrolled-repositories-only"
reversal: "Collect only the sessions of a list of repositories, in one store."
---

# Every thread is kept, each in the store of its one owner

**Question.** Which agent threads go into the searchable record, which holds only this repository's Claude Code
threads today?

**Answer.** I answered outside the options. No client session goes into my store, and a client's threads are still
kept, so that they can improve that client's own system. The agent then showed me the design this leads to, and I
accepted it as the premise of [the storage question](2026-12-24-plain-files-on-r2-with-a-store-for-each-owner.md):

- Every thread has one owner and goes to one store.
- **Mine** holds the threads of my own repositories.
- **One for each client** holds every session that touched that client's files, whole. The client rule beats the
  repository rule.
- **Private** holds a thread that matches neither. It is kept and never shared.
- Every store has the same tables. A question opens only the stores it holds a key for.

**Rationale.** On December 3 I limited collection to a list of repositories, because one shared store could not hold
client work. Separate stores remove that reason, and a thread nobody collected is lost for later learning.

**Rejected.** My repositories alone, with client sessions left only on this machine (nothing learnt for the client).
Everything in one private store (client work mixed with mine). This repository alone.

**What follows.** Which threads belong to which owner is a list in private configuration on the machine. No client is
named in this repository.

**Not settled.** The owner of a session that touches the files of two clients.
