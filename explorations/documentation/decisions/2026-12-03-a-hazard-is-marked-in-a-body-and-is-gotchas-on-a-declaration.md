---
type: Decision
title: "a hazard is // hazard: in a body and the Gotchas section on a declaration"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/Comments.check.ts
---

Raised under [prose comments stay](2026-12-03-prose-comments-stay-and-the-loop-proposes.md): about 256 line
comments today warn of a hazard (research [11](../research/11-a-judged-sample-of-comments.md)). He was asked by
dialog, with the recommended option first, and chose it.

- Question: how is a hazard written?
- Answer: "`// hazard:` in a body, Gotchas on a declaration (Recommended)". Inside a function body a hazard is a
  line comment that starts `// hazard:`. On a declaration it is the **Gotchas** section of the doc block, so it
  reaches the reference. The law knows both forms and the loop never proposes deleting one.
- Rationale: the site can list every hazard of a module. Rejected: "`// hazard:` everywhere" (a hazard above an
  export would not be published); "No marked form" (nothing protects a warning from a proposed deletion).
- Reverse: drop the prefix from the law; the comments stay as prose.
