---
type: Decision
title: Enforce schema-owned operations in maintained code and tests
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - Owned code and tests
  - Include experiments
  - Include vendored code too
recommended: Owned code and tests
answer: Owned code and tests
decides: goals/schema-owned-operations
---

Enforce the rule across maintained source, tests, tooling and owned templates. Inventory scratch experiments and upstream copies separately. The [callable literal-kit guard](2026-12-05-literal-kit-callable-is.md) needs a recorded upstream patch.
