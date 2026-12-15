---
type: Decision
title: "file-processing's FileExtension and MimeType literal sets are built from npm mime-db"
date: 2026-12-14
state: answered
decides: goals/knowledge-substrate-ports#5
chose: benjamin
asked: dialog
options:
  - "Build from npm mime-db"
  - "Open pattern-checked strings"
  - "Hold file-processing"
recommended: "Build from npm mime-db"
answer: "Build from npm mime-db"
---

# file-processing's FileExtension and MimeType literal sets are built from npm mime-db

I chose; the agent recommended the same.

## Question

Wave B, file-processing: its `Artifact` and `Operation` schemas type a file's extension and media type with the kit's
`FileExtension` and `MimeType`, closed literal sets built from `@beep/data/MimeTypes`, which the goal keeps out. How
should those two kit modules come in?

## Answer

Vendor `FileExtension` and `MimeType` with their literal sets built from the npm `mime-db` package, pinned once in
the root catalog. The sets match upstream's, so file-processing behaves as upstream, and `@beep/data` stays out.

## Rationale

`mime-db` is the data `@beep/data/MimeTypes` copied, and it is already in `bun.lock` as a transitive dependency. An
open pattern-checked string would accept extensions and media types upstream refused.

## How to reverse

Record a new decision that types the two fields another way, and re-vendor the two kit modules to match.
