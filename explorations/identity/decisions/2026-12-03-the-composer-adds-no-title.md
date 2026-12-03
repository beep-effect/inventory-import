---
type: Decision
title: "the composer adds no title"
date: 2026-12-03
state: answered
---

Raised by the design panel: today's composer writes `title: "<Name>"` on every record, two candidates kept that and
two left it out, and Effect sets none. Nothing reads a title but generated JSON Schema and OpenAPI
(research [07](../research/07-effect-naming-apis.md)). He was asked by dialog, with the recommended option first,
and chose it.

- Question: does the composer add a `title` to what it names?
- Answer: "No title (Recommended)". The record is the identifier and the caller's description, nothing derived. A
  caller who wants a title writes one.
- Rationale: a class record written plainly has none, so a derived title would differ between the forms; the
  OpenAPI rule shortens component names itself. Generated JSON Schema and the OpenAPI document lose the title the
  composer adds today. Rejected: "Title is the name".
- Reverse: have `annotate` and `named` add `title`, and the law ask class records for one.
