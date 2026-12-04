---
type: History
title: "The documentation lens and verifier"
description: A live check of the workstation model calls and the tests that bound a finding to the source it quotes.
---

# The documentation lens and verifier

The [loop](../SPEC.md) gives the lens and verifier separate sessions. In a workstation run through
`reviewDocTargets` and `verifyDocFindings`, the only input was a synthetic function returning its argument.
Its block said “Doubles the supplied number.” The lens identified that sentence as stale. The Opus verifier
confirmed the finding and explained that the implementation returns the input unchanged.

The first live request exposed an incompatible top-level JSON Schema reference. Both calls accepted the
object-root schema used in the successful run. The source and test TypeScript projects passed their checks.
The review and block parser suites passed 25 tests. They exercise missing or duplicate verdicts, the excerpt
boundary, protected warnings, and the guard that prevents model calls in CI.
