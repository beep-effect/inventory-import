---
type: Decision
title: "Defer gist property parent triples until a vocabulary term needs one"
date: 2026-11-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Defer until a vocabulary term needs the field"
  - "Build the field now"
recommended: "Defer until a vocabulary term needs the field"
answer: "Defer until a vocabulary term needs the field"
governs:
  - packages/ontology/src/Constructs.rules.ts
  - packages/ontology/src/Project.rules.ts
  - packages/ontology/test/Generated.test.ts
---

No property in the first slice needed its gist parent’s own parent in the projected graph. The generated file
therefore omits that triple, and the independent construct gate rejects it if it appears. When a real term needs
the relation, the metamodel field, projector and allowlist must change together.

[Original decision 150](../DECISIONS.md#150-whether-a-gist-propertys-own-gist-parent-is-copied-now-2026-11-26)
