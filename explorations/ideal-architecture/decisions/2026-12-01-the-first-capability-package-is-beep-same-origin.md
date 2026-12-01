---
type: Decision
title: "the first capability package is @beep/same-origin"
date: 2026-12-01
state: answered
---

[SameOrigin moves whole to a foundation capability package](2026-12-01-sameorigin-moves-whole-to-a-foundation-capability-package.md)
left the name open. Asked by dialog on 2026-12-01. He chose the option the agent recommended.

- Question: what is the package called?
- Answer: "@beep/same-origin (Recommended)": `packages/foundation/capability/same-origin`. An import reads
  `@beep/same-origin/SameOrigin.middleware`.
- Rationale: named for the one rule it holds, so it cannot become a bucket for other HTTP code.
- Rejected: `@beep/http-guard` (a wide name invites files with one consumer). `@beep/cross-site`.
- Reverse: rename the package before a second package imports it. After that, each import line follows.
