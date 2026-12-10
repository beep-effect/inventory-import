---
type: History
title: Every dual already has its overload blocks
description: The overload law reads zero in every package on main, and a search of the source finds no exported dual it misses.
---

# Every dual already has its overload blocks

Measured on `main` at `8635320bcf`, CI run 48673426581, job "The documentation laws". In that job each of the 71
packages' `doc-findings` task printed `doc-overloads: extracted 0 places`. The workspace task `doc-ledgers` passed.
Since no documentation law keeps a ledger, one place in any package fails it. `doc-overloads` reads the shared block
and each overload's block of every exported dual, and of every member of an exported class or interface that a `dual`
call implements. For a member it also needs both calling forms declared.

To see whether the extractor misses a dual, the source was searched outside the law. An exported `const` typed with
call signatures that have no block of their own appears only in test support files (`inProcess.ts`, `ask.ts`,
`reviewModelFold.ts`), which no package exports. An exported `const` set to an untyped `dual(...)` appears only in
`Shapes.test.ts` fixtures and the `jobs.ts` test fixture. Every other untyped signature block found is either a
module-local helper or a member that `doc-overloads` already reads. DOC-1 asks a block of exports only.
`executeWithRetry` in `@beep/quickbooks-online` has one call signature and is an `Effect.fn`, not a dual.

No source file changed, so this step had no step-1 leftovers to fix. Step 6 still waits on steps 2 and 5. No
workstation test, type check, law, lint, fallow or turbo run was made. The numbers above are CI's.
