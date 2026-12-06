---
status: open
started: 2026-12-05
template: probe
libraries:
---

# helix

A Helix query client ported onto Effect's `Result`, `Schema`, and `DateTime`, checked like the rest of the repository.

## What was tried

The client was first a direct port that threw, switched, and called `JSON` and `Date`.

## What was found

Nothing outside this folder imports it. The wire strings stay the ones the server reads.
