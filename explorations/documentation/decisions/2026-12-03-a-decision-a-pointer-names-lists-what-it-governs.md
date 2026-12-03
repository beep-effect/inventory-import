---
type: Decision
title: "a decision that code points at lists what it governs, checked both ways"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/Comments.check.ts
---

Raised by research [03](../research/03-beep-effect-docgen.md) and
[11](../research/11-a-judged-sample-of-comments.md), under
[one checked pointer](2026-12-03-a-comment-carries-no-provenance-but-one-checked-pointer.md): beep-effect's decision
files list what they govern. He was asked by dialog, with the recommended option first, and chose it.

- Question: do our decision files carry a `governs:` list?
- Answer: "Yes, for decisions a pointer names (Recommended)". A decision that code points at gains a `governs:`
  list in its frontmatter, each entry a file and a declaration. The law checks that each entry resolves and that
  each pointer in code is listed. Only those decisions are touched.
- Rationale: a renamed or removed declaration fails the check, and the loop can list the decisions behind a changed
  file. Rejected: "No, existence is enough" (a decision whose code was deleted keeps looking live).
- Touches: the frozen `DECISIONS.md` logs cannot take the field; a pointer names a file of a `decisions/` folder
  only.
- Reverse: drop the both-ways clause and keep the existence check.
