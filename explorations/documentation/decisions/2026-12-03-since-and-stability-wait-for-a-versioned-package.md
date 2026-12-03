---
type: Decision
title: "@since and @stability are refused until a package is versioned"
date: 2026-12-03
state: answered
---

Raised by research [04](../research/04-this-repository-census.md): `@since` is on 754 places and every one reads
0.0.0, because no package is published or versioned; Effect requires `@since` and `@stability` on every export.
He was asked by dialog, with the recommended option first, and chose it.

- Question: what holds for `@since` and `@stability`?
- Answer: "Forbid both until a package is versioned (Recommended)". The checker refuses both tags now. The day a
  package is published, a command stamps them from the release. The 754 tags are removed.
- Rationale: a tag with one possible value says nothing. Rejected: "Require @since 0.0.0 everywhere" (about 8,000
  lines that carry no information today); "Require @since and @stability" (stability is real information, since is
  not yet).
- Supersedes: the wish in the capture for consistent `@since`.
- Reverse: require the tags in the checker and stamp them once with a command.
