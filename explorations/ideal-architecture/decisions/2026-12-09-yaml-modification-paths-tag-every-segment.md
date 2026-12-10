---
type: Decision
title: "yaml's modification error tags every segment of its path"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Tag every segment"
  - "Exception for this line"
  - "Spell indices as text"
recommended: "Tag every segment"
answer: "Tag every segment"
decides: goals/modeling-ports
---

# yaml's modification error tags every segment of its path

## Question

`YamlModificationError.path` echoes the path a failed `YamlFormat.modify` was asked for: a list whose segments are a
mapping key (a string), a finite sequence index (a number) or a tagged non-finite index (`NonFiniteIndex`). The unions
law refuses a union of a string, a number and a tagged class that is not closed with `S.toTaggedUnion`. Does the
error's path change shape, does the line take an exception, or do the indices become text?

## Answer

"Tag every segment". `YamlModificationError.path` closes with `S.toTaggedUnion`, and every segment carries a tag:
a key, a finite index and a non-finite index are each a tagged case. The public shape differs from upstream's;
nothing outside yaml used it, and the navigation `modify` does still receives the path as it was asked.

- Rejected: "Exception for this line", a new exception the port's constraints refuse without his word; "Spell
  indices as text", which loses the difference between the key `"0"` and the index `0`.
- Lands with: [goals/modeling-ports](../../../goals/modeling-ports/SPEC.md).
- Reverse: return the path to upstream's union of string, number and `NonFiniteIndex` and except the line from the
  unions law.
