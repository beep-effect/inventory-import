---
type: Decision
title: "A thread whose owner is not certain goes to the private store, marked to sort"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
decides: goals/agent-threads#2
options:
  - "Private store, marked to sort"
  - "Keep on this machine"
  - "Your store, unless two clients"
recommended: "Private store, marked to sort"
answer: "Private store, marked to sort"
---

# A thread whose owner is not certain goes to the private store, marked to sort

**Question.** Where does a thread go when its owner is not certain? Three kinds were found: a thread that opened files of
two or more clients, one that read mail or shared files through a connector with no client's folder open, and one in
which I typed a client's name but no client's file was opened.

**Answer.** I chose; the agent recommended the same. It goes to the private store with a mark that says why. No learning
pass reads it, nothing waits on me, and I can move one thread or a whole kind later.

**Rationale.** The thread is safe off the machine at once, and the mistake it could make is the harmless one. This
settles what [every thread is kept](2026-12-24-every-thread-is-kept-in-its-owners-store.md) left open, the owner of a
session that touches the files of two clients.

**Rejected.** Keeping it on this machine until I say whose it is (this machine would hold the only copy). My own store
for all but the threads of two clients (some of them hold a client's mail).
