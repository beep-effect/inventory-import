---
type: Decision
title: Count live root invocations in the closure scan
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - Live root invocations
  - Every literal match
recommended: Live root invocations
answer: Live root invocations
---

I chose “Live root invocations” for the [root-scripts acceptance scan](../../../goals/root-scripts/SPEC.md).
The agent recommended the same. A current instruction to invoke a removed script from the repository root fails
the scan. Keep dated records, examples that demonstrate the Bash hook or command rewrite, and commands that run
inside a package whose scripts still include the name.
