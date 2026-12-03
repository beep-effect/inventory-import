---
type: Decision
title: "Words in a page's address keep their spelling"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep URL words"
  - "Rename query values only"
recommended: "Keep URL words"
answer: "Keep URL words"
---

Raised by [goals/pascal-case-literals](../../../goals/pascal-case-literals/SPEC.md), from its census. He was asked by
dialog, with the recommended option first.

- Question: words in an address (`?step=upload` on the import, the Items `sort` and `filters` parameters, paths such
  as `/items`, the vendored data table's operators): rename them?
- Answer: "Keep URL words (Recommended)". A word a person sees in the address bar, and may bookmark or share, stays
  as it is and is marked. "I chose; the agent recommended the same."
- Rationale: links people saved keep working, and a path cannot be PascalCase anyway. Rejected: "Rename query values
  only" (old links lose their step and sort).
- Reverse: rename the query words, with a decode that still reads the old ones.
