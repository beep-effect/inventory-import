---
type: Decision
title: "Lock-held rule bodies wait for one round at the close"
date: 2026-11-30
state: answered
---

Some rule bodies in `packages/catalog/domain` and `packages/usage/domain` are held word for word by the model locks
(`Catalog.lock.json`, `Usage.lock.json`). A rewrite to `.match` or to a schema changes the lock. Asked by dialog on
2026-11-30, for [schema-and-unions](../../../goals/schema-and-unions/SPEC.md). He chose the option the agent
recommended.

- Question: how are the lock-held bodies handled?
- Answer: "One round at the close (Recommended)". A lane leaves a lock-held body as it is and lists it. At the close
  Benjamin gets one list with each body before and after, and approves the lock update once.
- Rejected: a question from each lane. Leaving the held bodies out as named exceptions.
- Where: the goal's step 9.
- Reverse: name the held bodies as exceptions in `unions:check`.
