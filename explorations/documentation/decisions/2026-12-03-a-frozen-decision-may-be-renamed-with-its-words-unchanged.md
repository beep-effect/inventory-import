---
type: Decision
title: "A frozen decision may be renamed with its words unchanged"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Freeze allows a pure rename"
  - "Exempt the ten"
  - "Qualified pointers after all"
recommended: "Freeze allows a pure rename"
answer: "Freeze allows a pure rename"
---

Giving ten answered decisions [unique slugs](2026-12-03-decision-file-names-are-unique-across-the-repository.md)
left their old paths empty. The [freeze](../../knowledge-format/decisions/2026-12-03-a-decision-is-frozen-once-answered.md)
refused all ten. He was asked by dialog, with the recommended option first, and chose it.

- Question: How should the freeze handle an answered decision that moves to a new path?
- Answer: Freeze allows a pure rename. Exactly one new decision file must preserve the old decision under the existing
  freeze rules, and every link to it must resolve.
- Rationale: A move preserves the recorded answer and lets a slug identify one decision. “Exempt the ten” would need
  another exception for a later collision. “Qualified pointers after all” would require the packet name in a pointer.
- Reverse: Require a frozen decision to stay at its original path.
