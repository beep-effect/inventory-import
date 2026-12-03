---
type: Decision
title: "Any const or class may hold twins"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Any const or class"
  - "Schemas only"
recommended: "Any const or class"
answer: "Any const or class"
---

The catalog-domain census raised what “a schema and its type twin” covers in [the one-record decision](2026-12-03-a-shape-is-one-record-and-every-export-has-a-category.md). He was asked by dialog, with the recommended option first, and chose it.

- Question: Which values may share their documentation record with a twin?
- Answer: "Any const or class (Recommended)". A const or class shares one record with its same-named type alias, interface or namespace. This includes service classes and function consts.
- Rationale: The hand census placed the tags on these values and counted 405 twins. The model counted 407 using that reading. “Schemas only” would split records the census treated as one.
- Reverse: Restrict merging to schema values and give the other twins separate records.
