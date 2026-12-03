---
type: Decision
title: "a schema another file can reach is an export, in whatever form it is exported"
date: 2026-12-03
state: answered
---

Raised by the sceptic's audit of the law prototype (`scratchpad/experiments/identity/law-audit/AUDIT.md`) and by the
review of the draft goal, which found the question had been written down as settled without being asked. 14 schemas
sit in 11 exported objects (`authSettingCodecs`, `readSchemas` and nine more), and the prototype did not read 7
exported schemas written in five other forms. He was asked by dialog, with the recommended option first, and chose
it.

- Question: is a schema exported when another file reaches it only through an exported object, a namespace or a
  default export?
- Answer: "Yes, each is named (Recommended)". Anything another file can reach is an export: an `export const`, a
  member of an exported object, a namespace member, a default export. Each takes its name through `$I.annotate`, or
  moves to its own `export const`. A module-local const that nothing exports stays unnamed.
- Rationale: the law stays syntactic and has no way round it; "exported" then means what
  [classes and exports take their name from the composer](2026-12-03-classes-and-exports-take-their-name-from-the-composer.md)
  meant by it. Rejected: "No, only `export const`" (an exported object becomes the way to skip the law).
- Reverse: have the law read `export const` declarations only.
