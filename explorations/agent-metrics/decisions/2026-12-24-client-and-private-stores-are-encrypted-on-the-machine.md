---
type: Decision
title: "The client stores and the private store are encrypted on the machine before upload; mine is not"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
decides: goals/agent-threads#10
options:
  - "Client and private stores"
  - "Every store"
  - "No store"
recommended: "Client and private stores"
answer: "Client and private stores"
---

# The client stores and the private store are encrypted on the machine before upload; mine is not

**Question.** Are threads encrypted on the machine before they are uploaded? A rule of my workstation's own repository
says that raw evidence is encrypted before it leaves the host. The record strips secrets and uploads the rest as text
anyone with access can read.

**Answer.** I chose; the agent recommended the same. The client stores and the private store are encrypted here first,
with a key kept in 1Password. My own store stays readable, and the workstation's repository gets a dated exception that
says so.

**Rationale.** A leaked storage token then shows nothing of a client's. My own threads stay open to DuckDB and to search
without a second copy. This settles what
[plain files on R2](2026-12-24-plain-files-on-r2-with-a-store-for-each-owner.md) left open. The cost: if a key is lost,
that store is lost, so the key is kept apart from this machine and a restore is proven with it.

**Rejected.** Every store (searching my own threads would need a decrypted copy, and what was sent would be sent again).
No store (anyone holding a store's token could read a client's threads).
