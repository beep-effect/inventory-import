---
type: Decision
title: "the documentation model's schema stays in the CLI and moves to its own tooling package when doc-site begins"
date: 2026-12-03
state: answered
---

Raised by `doc-standard`, step 3, which put the model's schema in the repository's CLI beside the extractor that
fills it: the site of `doc-site` will read the same model, and a site should not import a CLI. He was asked by
dialog, with the recommended option first, and chose it.

- Question: where does the documentation model's schema live?
- Answer: "Move it when doc-site begins (Recommended)". The schema stays in the CLI while only the CLI reads it, and
  moves to its own tooling package when `doc-site` begins, the first time a second reader needs it.
- Rationale: one reader needs no package of its own, and the move is made when a second reader shows what the
  package must export. Rejected: "Own package now" (a package with one reader, shaped before its second reader
  exists); "Stay in the CLI for good" (the site would import the CLI).
- Changes: nothing now; the move is part of `doc-site` when it begins.
- Reverse: keep the schema in the CLI and let the site read the model's JSON alone.
