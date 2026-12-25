---
type: Decision
title: "Threads are stored as compressed plain files on R2, with a separate store for each owner"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "Plain files on R2 first"
  - "Iceberg catalog from the start"
  - "My own machines"
recommended: "Plain files on R2 first"
answer: "Plain files on R2 first"
reversal: "Register the same Parquet files in Cloudflare's Iceberg catalog; the files do not move."
---

# Threads are stored as compressed plain files on R2, with a separate store for each owner

**Question.** How are the agent threads stored? Every option saved each new line once and gave me, each client and the
private threads separate stores.

**Answer.** I chose; the agent recommended the same. Threads are compressed plain files on R2, with Parquet tables
beside them that DuckDB reads. The Iceberg catalog gets a trial on my own store when a second learning pass starts
writing.

**Rationale.** It is the simplest to run and to erase from. It keeps
[plain files first](2026-12-03-plain-files-first.md), whose reopening condition is two writers that need to change the
same table at once. A second learning pass is that second writer.

**Rejected.** The Iceberg catalog from the start (erasing takes more steps, and it is untried with these files). My own
machines (I would look after the disks, and a copy in the same building does not survive a fire or a theft).

**Not settled.** Whether the client and private stores are also encrypted with a key held on the machine before they
leave it.
