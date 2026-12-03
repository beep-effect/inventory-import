---
type: Decision
title: "in a pattern-key package, private is a kind the package does not open"
date: 2026-12-03
state: answered
---

Raised by [goals/public-surface](../../../goals/public-surface/SPEC.md), step 4, from
[the census](../research/06-public-surface-census.md). He was asked by dialog, with the recommended option first,
and chose it.

A pattern key opens every file of its kind, read or not. In `@inventory/review` 99 of the 146 opened files are
imported by nothing outside the package; over every pattern-key package it is 214 of 648.

- Question: what does "private" mean in a pattern-key package?
- Answer: "Private = a kind not opened (Recommended)". The surface there is decided by kind, as module-taxonomy
  decision 25b and [imports.md](../../../docs/standards/imports.md) IM-9 chose. A file that must be private is of a
  kind the package does not open or, outside a UI package, sits under `internal/`. No law reads "opened but
  unread", and nothing moves.
- Rationale: a file would otherwise flip between public and private as importers come and go. Rejected: "Report
  unread opened files" and "Refuse unread opened files" (214 files to settle).
- Lands with: [goals/public-surface](../../../goals/public-surface/PLAN.md), step 5 (the standard says it).
- Reverse: have the law list the opened files nothing outside reads.
