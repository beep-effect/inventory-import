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

## Stale queue audit

The three complexity warnings on the step 1 queue are shared by later pull requests. The seven command-line fixtures in
[DocStale.test.ts](../../../packages/tooling/tool/cli/test/DocStale.test.ts) passed on the landed implementation.

- `historicalBaseline` follows Git history across merge parents and renames. Fixtures cover the second parent, staged and committed renames, and a comment restored to its earlier wording.
- `readQueue` owns package ledger reads and writes. Fixtures cover explicit review acknowledgments and two simultaneous writers preserving each other's entries.
- The per-export callback inside `readQueue` compares the saved and current code and block hashes. Fixtures distinguish a body-only change from rewritten documentation and track a type re-export under its written alias.

These are advisory complexity findings. The fixtures establish behavior for those cases. Branch coverage for the three functions was not measured separately. The review found no specific incorrect queue result requiring a change.
