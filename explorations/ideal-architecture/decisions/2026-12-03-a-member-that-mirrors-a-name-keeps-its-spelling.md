---
type: Decision
title: "A literal member that mirrors a name keeps that name's spelling"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep, they mirror a name"
  - "Rename members, map to the name"
  - "Rename the names too"
recommended: "Keep, they mirror a name"
answer: "Keep, they mirror a name"
---

Raised by [goals/pascal-case-literals](../../../goals/pascal-case-literals/SPEC.md), from its census. He was asked by
dialog, with the recommended option first.

- Question: some members are the name of something else: a property key or D1 column (`Field`: `sku`, `unitCost`,
  `isActive`), a file ending (`KindEnding`: `command`, `screen`, `schema`, the ending of some 1,100 files), an
  HttpApi group or endpoint name (`imports`, `beginUpload`, read as `client.imports.beginUpload`). What happens to
  them?
- Answer: "Keep, they mirror a name (Recommended)". A member that must equal a property key, a column, a file or
  folder name or an API accessor keeps that name's spelling, marked `// literal-case: names <what>`. No file,
  column or object key is renamed. "I chose; the agent recommended the same."
- Rationale: the member and the name are one thing; a mapping at every meeting point, or renaming the names, costs
  more than the accessor gains. Rejected: "Rename members, map to the name" and "Rename the names too".
- Reverse: rename the marked members with a mapping to the name they mirror.
