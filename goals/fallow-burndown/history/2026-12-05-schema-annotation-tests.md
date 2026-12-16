---
type: History
title: Branches in three schema annotation tests
description: Preserve the expected browser error descriptions and documentation facets while simplifying their assertions.
---

# Schema annotation tests

Fallow reported three test callbacks at cyclomatic 8. The client browser-error callback measured 0 cognitive.
The two CLI documentation callbacks measured 1 cognitive each. Both files at the starting commit
`d9b7fda58` matched the [earlier Fallow report](https://github.com/beep-effect/inventory-import/actions/runs/47504523135/artifacts/15926482093)
byte for byte against its source revision `28657ebd7`.

The client case still checks each of the seven schema and field descriptions. The CLI cases still check the
schema and block annotations, the null default for Shelf and the class and term in both ontology pointers.
Object matching makes each missing annotation fail at the expected property. The complete annotation records
for Item, Added, Lost and Row retain their exact outer field checks.
