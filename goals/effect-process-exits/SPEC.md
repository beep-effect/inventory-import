---
type: Goal
title: Effect process exit codes
description: Detect direct process exits, guide agents choosing how Effect reports a command outcome, and migrate the violations found by the check.
status: done
from: explorations/ideal-architecture
---

# Effect process exit codes

## Objective

Benjamin requested this goal on 2026-12-05 after finding `process.exitCode = 2` on the invalid-arguments path in
[docLoopCrash.ts](../../packages/tooling/tool/cli/test/support/docLoopCrash.ts). Give agents a deterministic check for
direct process-status handling and a trait for choosing how to express an outcome through Effect. Run the check over
its full scope and migrate every violation. The [plan](PLAN.md) tracks the work.

## Evidence

- The crash fixture calls `BunRuntime.runMain` only after validating its arguments. A valid invocation writes a marker
  and sends itself `SIGKILL` at a publication boundary. The [recovery test](../../packages/tooling/tool/cli/test/DocLoopCommand.test.ts)
  accepts a signal report or status 137 and verifies the marker.
- [CheckStopped and HookRefused](../../packages/tooling/tool/cli/src/Cli.errors.ts) carry `[Runtime.errorExitCode] = 2`.
  Each has a specific meaning. [Forward](../../packages/tooling/tool/cli/src/commands/Forward/Forward.schema.ts) carries
  a child command's status on its own typed failure.
- At `b9926aa7d`, a case-insensitive search for `process.exit(` and assignments to `process.exitCode` across
  3,488 tracked JS/TS files found 17 files. One is the crash fixture. Six are tests containing child-program
  strings, including [Strict.test.ts](../../packages/tooling/tool/cli/test/Strict.test.ts). Ten are under agent
  skills, including five assignments in the ontology validator copied from beep-effect. The
  [skill provenance table](../../.agents/skills/README.md) identifies their sources. This is a starting inventory.
  The binding-aware check must also find imports under another name.
- Invoking the fixture with no arguments at that revision returned status 2 with zero bytes on stdout and stderr.

## Scope

Check every first-party executable JS or TypeScript file, including helpers, test bodies, fixture entry points and
owned tooling. Resolve the process binding even in files that have no runtime import. Diagnose calls to
`process.exit` and writes to `process.exitCode`. A status read, a child-process result and the crash fixture’s
intentional signal each have their own meaning and pass the check.

## Non-goals

Simulated child-program strings, upstream skill bundles and archived source text are outside the scan. Ownership
applies file by file under the skills directory, so first-party tooling there remains covered.

## Constraints

Keep the crash test's marker, interruption point and abrupt process death observable. Preserve each migrated
command's status, output and finalization behavior. The [executable failure guidance](../../docs/standards/no-throw.md)
calls for default teardown for expected failures, with a specific status on the typed failure when needed.
Reserve custom teardown for a status that depends on the whole `Exit`. Use the [trait standard](../../docs/standards/traits.md)
for approval, registration and evaluation.

## Acceptance

- [x] A deterministic check in `bun run check` reports each violation with its file, line and suggested repair.
  Its tests cover the original fixture, permitted lookalikes and every supported syntax form.
- [x] The full scan passes after migration. The plan records the scanned revision, the findings and the disposition
  of candidates that required inspection.
- [x] Invalid arguments return status 2 with empty stdout and stderr. An unrelated failure still produces its
  diagnostic. Subprocess tests cover both cases and both abrupt publication boundaries. Each additional migration
  has a regression check for its externally observable behavior.
- [x] The [registered trait](../../.agents/traits/let-typed-failures-carry-exit-codes.md) has an approval decision and an entry in the trait standard.
- [x] The trait meets the evaluation thresholds in the trait standard on examples of good and poor choices ([evaluation](TRAIT-EVALUATION.md)).

## Decisions

- [Source covered by the law](../../explorations/ideal-architecture/decisions/2026-12-05-process-exits-scope.md)
- [How a command outcome maps to an exit code](../../explorations/ideal-architecture/decisions/2026-12-05-process-exits-teardown.md)
- [Invalid-argument output from the crash fixture](../../explorations/ideal-architecture/decisions/2026-12-05-process-exits-fixture-output.md)
- [The guard runner as the law's one exception](../../explorations/ideal-architecture/decisions/2026-12-09-process-exits-guard-runner.md)
- [Trait wording and registration](../../explorations/traits/decisions/2026-12-05-let-typed-failures-carry-exit-codes.md)
