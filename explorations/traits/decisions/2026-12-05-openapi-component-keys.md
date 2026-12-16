---
type: Decision
title: Reserved OpenAPI component names are data
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - Treat names as data
  - Preserve assignment behavior
recommended: Treat names as data
answer: Treat names as data
decides: goals/pure-accumulation
---

I chose to publish every OpenAPI component name as an own data property, including `__proto__`. The first entry still supplies the schema when equal aliases fold to the same name. A reserved name cannot change the prototype of the published component dictionary.
