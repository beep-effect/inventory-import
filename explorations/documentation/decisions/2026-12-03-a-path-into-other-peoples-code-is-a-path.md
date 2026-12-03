---
type: Decision
title: "a path into other people's code is a path: the law counts it"
date: 2026-12-03
state: answered
---

Raised by `doc-standard`, step 8: of the 1,271 places the path law counts, a minority are paths into code that is
not ours, such as `node_modules/alchemy/src/TelemetryRelay.ts` or `effect/reactivity/Atom.ts:2532`. He was asked by
dialog, with the recommended option first, and chose it.

- Question: does [no path in a comment](2026-12-03-no-path-in-a-comment-code-is-named-or-linked.md) cover a path
  into upstream code?
- Answer: "Yes, count them (Recommended)". Such a reference becomes the module and the identifier in backticks, or
  a link with a pinned version, in `doc-migration`.
- Rationale: an upstream file moves between versions as ours do. Rejected: "Exempt node_modules/ only"; "Exempt
  all upstream paths".
- Reverse: let the law pass a path that starts `node_modules/` or names an upstream package, and write its ledger
  again.
