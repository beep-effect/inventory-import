---
type: Reference
title: "Effect process exit codes, inventory"
description: "Every place in tracked JS and TypeScript at eeff4916c that names a process exit or an exit code, with its owner and disposition under the agreed scan boundary: two violations, the lookalikes that pass and why, and what the boundary leaves out by provenance."
about: goals/effect-process-exits
---

# Inventory

Step 1 of the [plan](PLAN.md), taken at `eeff4916c` (origin/main, 2026-12-09) under Benjamin's
[scan boundary](../../explorations/ideal-architecture/decisions/2026-12-05-process-exits-scope.md): all first-party
executable JS and TypeScript, wherever it lives. Simulated child-program strings count as data, and upstream skill
bundles are left out according to their provenance.

## What was searched

The search covered `git ls-files` for `*.ts`, `*.tsx`, `*.js`, `*.jsx`, `*.mjs`, `*.cjs`, `*.mts` and `*.cts`: 4,143
files. Of these, 4,125 are outside `.agents/` and 18 are inside it. The text searches were:

- `process.exit`, `.exit(`, and assignments to `exitCode`, ignoring case;
- every import of `process` or `node:process` under any name: default, namespace, named, and `require`;
- `globalThis.process`, literal bracket access (`["exit"]`, `["exitCode"]`) and destructuring of `exit` or `exitCode`;
- `process.exit`, `process.exitCode`, `process.reallyExit`, `process.abort` and `process.kill` under any binding name.

The step 2 law re-reads the same files from their syntax trees and must agree with this table.

## Counts

| Disposition | Places | Files |
| --- | --- | --- |
| Violation, migrate | 1 | 1 |
| Violation, needs inspection (Benjamin's) | 1 | 1 |
| Passes: a child program held as a string | 15 | 8 |
| Passes: a child process's status read | 11 | 7 |
| Passes: another value named `exitCode` | 4 | 2 |
| Passes: the crash fixture's intentional signal | 1 | 1 |
| Passes: a process import with no exit | 16 | 16 |
| Passes: `globalThis.process` read for a builtin | 12 | 7 |
| Left out: upstream skill bundles | 50 | 10 |

There are also about 50 calls to `Effect.exit` and four to `GuardStep.Exit`. They are Effect values rather than
process exits, so none is listed.

## Violations

| File:line | Code | Binding | Owner | Disposition |
| --- | --- | --- | --- | --- |
| `packages/tooling/tool/cli/test/support/docLoopCrash.ts:106` | `process.exitCode = 2` | default import of `node:process` | the tooling CLI's tests (`goals/doc-loop`) | Migrate in step 3. Invalid arguments become a typed failure that carries `[Runtime.errorExitCode] = 2` and `[Runtime.errorReported] = false`, run through `BunRuntime.runMain`. Status 2 and zero bytes stay as [decided](../../explorations/ideal-architecture/decisions/2026-12-05-process-exits-fixture-output.md). |
| `packages/tooling/tool/cli/src/commands/Guard/bin.main.ts:26` | `teardown(exit, (code) => Process.exit(code))` | namespace import of `node:process` as `Process` | the guard supervisor (`goals/ci-speed`, the run guard) | Needs inspection: see below. |

### The guard supervisor's runner

The supervisor's entry point builds its own runner with `Runtime.makeRunMain` and gives the runtime's default teardown
an `onExit` that calls `Process.exit(code)`. The status therefore already comes from the failure, as the
[teardown decision](../../explorations/ideal-architecture/decisions/2026-12-05-process-exits-teardown.md) asks. The
runner differs from `BunRuntime.runMain` only in its signal wiring. `runMain` (`@effect/platform-node-shared`'s
`NodeRuntime.runMain`) adds SIGINT and SIGTERM listeners that interrupt the main fiber. The supervisor installs its own
SIGINT, SIGTERM and SIGUSR2 listeners (`Supervisor.task.ts`) and sends its stop signal to its own process group, so it
receives that signal too. Under `runMain`, that signal would interrupt the supervisor and cut short the grace period
it exists to hold. Neither Node nor Bun can set a process's status without `process.exit` or `process.exitCode`.

Moving this file to `runMain` changes the supervisor's behaviour. Leaving it in place needs a listed exception, and an
exception is Benjamin's decision. The choice is put to him in step 3.

## Passes

### A child program held as a string

Each of these is the text of a program that a test or an example hands to another process. In the syntax tree it is a
string or a template literal, not a call. This matches the scope decision's "simulated child-program strings as data".

| File:line | What |
| --- | --- |
| `packages/ontology/test/ReasonMachine.test.ts:697` | `stubbornChild`, a child that ignores SIGTERM |
| `packages/tooling/tool/cli/test/CheckRecorder.test.ts:633` | `-e process.exit(3)` for a failing task |
| `packages/tooling/tool/cli/test/Hook.test.ts:86` | `otherProgram`, another checkout's hook |
| `packages/tooling/tool/cli/test/HookCommand.test.ts:204`, `:504`, `:612` | other checkouts' hooks |
| `packages/tooling/tool/cli/test/Strict.test.ts:108`, `:151` | stand-ins for the compiler (template literals) |
| `packages/tooling/tool/cli/test/Vitest.test.ts:52`, `:63` | the vitest stand-in `standIn` (one template literal) |
| `packages/tooling/tool/cli/src/Repo.service.ts:366` | doc example: `-e process.exit(3)` |
| `packages/tooling/tool/cli/src/commands/Infra/Workstation.service.ts:140`, `:193`, `:221`, `:245` | doc examples: `-e` programs |

The doc examples sit inside comments, where the code is also a string. When an example is type-checked and run as a
test, its generated source is not tracked and holds the program as a string as well.

### A child process's status read

| File:line | What |
| --- | --- |
| `packages/tooling/tool/cli/test/support/proc.ts:374`, `:378` | `exitCode` of a stand-in child handle |
| `packages/tooling/tool/cli/src/commands/Guard/RunGuard.service.ts:285`, `:298` | the workload's `exitCode`, handed on |
| `packages/tooling/tool/cli/src/commands/Ci/PrePushProcess.task.ts:116` | `handle.exitCode` |
| `packages/tooling/tool/cli/src/commands/Docs/DocLoopReview.task.ts:101` | `child.exitCode` |
| `packages/tooling/tool/app-map/test/Scrub.test.ts:128` | `child.exitCode` |
| `apps/inventory/cli/src/App.service.ts:157` | `handle.exitCode` |
| `packages/tooling/tool/cli/src/commands/Check/CheckSummary.task.ts:117`, `:165`, `:202` | a task's recorded `exitCode` field |

### Another value named `exitCode`

These are members of an error class in `@beep/utils` and are not the process's: `packages/foundation/modeling/utils/src/Errors.ts:135`
(doc example `this.exitCode = exitCode`) and `packages/foundation/modeling/utils/test/Errors.test.ts:28`, `:63`, `:74`.

### The crash fixture's intentional signal

`packages/tooling/tool/cli/test/support/docLoopCrash.ts:51`: `process.kill(process.pid, "SIGKILL")` after the marker is
written. The recovery test (`DocLoopCommand.test.ts`) reads this abrupt death, which passes under the SPEC's scope.
The other calls to `Process.kill` send signals to other processes (`ProcessSignals.service.ts`, `HostBudget.service.ts`,
`LeftoverHost.service.ts`, `RunGuard.service.ts:97`, `bin.main.ts:55`, and the tests `Attack.slow.test.ts`,
`Watchdog.slow.test.ts` and `RunGuardHost.test.ts`). None of them writes a status.

### A process import with no exit

There are 18 files that import `node:process`; 16 of them have no exit. Most use a namespace import named `Process`. Others use the default
`process` import (the crash fixture) or a named import (`execPath` in `agent-record/src/Schedule.command.ts`, and
`threadCpuUsage` in `catalog/host/test/OutcomeRows.property.test.ts`). Apart from the two violations above, none
calls `exit` or writes `exitCode` through its binding. The law resolves these bindings, so a renamed import is read
the same as the global.

### `globalThis.process` read for a builtin

`@beep/utils` (`FileSystem.ts`, `Path.ts`, `NodeUrl.ts`, `HostProcess.ts`) reads
`globalThis.process?.getBuiltinModule`. Its tests and the vendored copy (`TaggedError.equivalence.test.ts`,
`HostProcess.test.ts`, `Vendor/VendorSubset.data.ts`) redefine that property. None of these files exits.

## Left out by provenance

Under `.agents/skills/`, every JS and TypeScript file at this revision belongs to an upstream bundle, according to
[the skills' provenance](../../.agents/skills/README.md):

| Folder | Upstream | Places |
| --- | --- | --- |
| `design-taste-frontend/scripts/` (7 files) | Leonxlnx/taste-skill 2.1.5, vendored | 42 |
| `shadcn/scripts/showcase-coverage.mjs` | shadcn-ui/ui `skills/shadcn`, vendored | 2 |
| `ontology-foundational-auditor/scripts/validate_artifacts.ts` | beep-effect `3933c9da187`, copied | 5 writes to `process.exitCode` |
| `ontology-foundational-auditor/scripts/validate_artifacts.test.ts` | beep-effect, copied | 1, in a child-program string |

The skills README names three ontology files as this repository's own. All three are Markdown. The law decides
ownership file by file: it leaves out these upstream folders by name and reads every other file under `.agents/`. A
first-party script added there is therefore read, and so is a new upstream bundle until it is named. The file
`effect-first-development/references/observability-runtime.md` matches the search but is Markdown, so it is outside
the scan.
