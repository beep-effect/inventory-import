---
type: Decision
title: "no repository path in a comment: code is named in backticks or linked with @see"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/Comments.check.ts
---

Raised by research [11](../research/11-a-judged-sample-of-comments.md), under
[a comment carries no provenance](2026-12-03-a-comment-carries-no-provenance-but-one-checked-pointer.md): 6 of the 8
sampled comments that name a file name live code, not history. He was asked by dialog, with the recommended option
first, and chose it.

- Question: does the ban on a repository path cover a path to code?
- Answer: "No paths at all; names and links (Recommended)". The ban is kept whole. A reference to code is a
  backticked identifier, or an `@see {@link X}` in a doc block, which the checker resolves, so a rename fails the
  check. About 370 distinct paths are rewritten.
- Rationale: nothing names a folder that can move. Rejected: "Allow code paths, checked" (a path that still
  resolves after its file changed meaning stays unnoticed).
- Reverse: allow a path that resolves, and have the law check it.
