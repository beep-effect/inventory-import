---
status: open
started: 2026-12-14
template: probe
libraries:
---

# Shelf counts as an OWL 2 projection

Can the same event field describe the ontology and supply facts about individual shelves?

## What was tried

[The example](../../identity-ontology-as-projection/README.md) uses the scratchpad ontology library.
This directory holds the test so the scratchpad runner discovers it.

## What was found

The field supplies the range and comment. Its event supplies the value. Functional updates replace the
previous count in memory. Both OWL serializations describe the vocabulary independently of those writes.

Renaming the in-memory aggregate to `StorageBin` left the three snapshots and both clients unchanged.
Typed pointers on the ID schema and units field bind the implementation to the public vocabulary.
