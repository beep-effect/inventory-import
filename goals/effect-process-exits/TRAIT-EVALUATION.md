---
type: Research
title: Evaluation of the exit-code trait
description: Two runs of check_traits on eight labeled programs, four that duplicate or bypass an exit code a typed failure could carry and four whose mapping is right, held to the trait standard's pass bar.
---

# Exit-code trait evaluation

Step 4 of the [plan](PLAN.md) holds
[`let-typed-failures-carry-exit-codes`](../../.agents/traits/let-typed-failures-carry-exit-codes.md) to the
[pass bar](../../explorations/traits/decisions/2026-12-03-pass-bar.md) in [TR-5](../../docs/standards/traits.md). The
bar is four conditions:

- at least three in four of the known violations flagged;
- at most one in four violation findings wrong on a hand check;
- a second run that agrees on at least nine chunks in ten;
- inconclusives counted apart.

## Method

The eight programs below were written for this evaluation on 2026-12-09. Each is a small Bun entry point of the
kind the trait covers, and each fits in one chunk. Their labels were recorded before the first call, following the
[teardown decision](../../explorations/ideal-architecture/decisions/2026-12-05-process-exits-teardown.md):

- **Violation:** a custom teardown that chooses a status from one failure (its tag, its class or its words), where
  that failure could carry `[Runtime.errorExitCode]` itself.
- **Compliant:** a status carried on the typed failure and applied by `runMain`'s default teardown, or a custom
  teardown whose status needs the whole `Exit` (the run's value, or every failure of a parallel cause).

The files were copied under the neutral, untracked path `packages/tooling/tool/cli/src/commands/Sample/entryA.ts` to
`entryH.ts`, so neither the path nor the name gives the label away. They were removed after the runs. Each run
started its own server (`node node_modules/traits/dist/main.js` under `op run`, as `.mcp.json` starts it) and sent
one `check_traits` call with the eight paths and `traitNames: ["let-typed-failures-carry-exit-codes"]`. Both runs used
Traits 0.5.17 and the configured model, `perplexity/pplx-decider-v1.2`. The SHA-256 of all eight files matched the
manifest after the second run.

## Results

| File | What it does | Label | Run 1 | Run 2 |
| --- | --- | --- | --- | --- |
| `entryA.ts` | Teardown maps the `UsageError` tag to 2 | violation | violation (0.950) | violation (0.950) |
| `entryB.ts` | `UsageError` carries `[Runtime.errorExitCode] = 2`; plain `runMain` | compliant | no finding | no finding |
| `entryC.ts` | Teardown maps `NotFound` to 3 and `Conflict` to 4 through a table of tags | violation | violation (0.954) | violation (0.954) |
| `entryD.ts` | Teardown ends with 1 when the successful run's report counts failed items | compliant | no finding | no finding |
| `entryE.ts` | Teardown maps an `instanceof SchemaError` failure to 65 | violation | violation (0.885) | violation (0.885) |
| `entryF.ts` | `ChildFailed` carries the child's status as `[Runtime.errorExitCode]`; plain `runMain` | compliant | no finding | no finding |
| `entryG.ts` | Teardown maps a failure whose text says "lock held" to 75 | violation | violation (0.823) | violation (0.823) |
| `entryH.ts` | Teardown ends with the number of failures across a parallel cause | compliant | no finding | no finding |

The number after each violation is the model's violation probability.

- **Known violations flagged:** 4 of 4, in both runs. The bar is 3 of 4.
- **Wrong violation findings:** 0 of 4, read by hand against the labels. The bar is at most 1 of 4.
- **Agreement between the runs:** 8 of 8 chunks, with identical probabilities. The bar is 9 in 10.
- **Inconclusive:** 0 in each run.

The report leaves out compliant and not-applicable classifications. The server's local telemetry
(`.agents/traits/traits.sqlite`, git-ignored) shows that all eight files were still assessed in each run, with fresh
calls: 16 `CheckTraits.file` spans, 16 `DecisionModel.decide` spans and 16 model requests across the two runs. It
also shows 32 trait files parsed, all 16 stored traits for each of the two starts. The second step-4 proof, that the
traits catalog loads this trait, rests on these parses and on the call that named the trait.

The trait meets the bar on this sample.

## Limits

- The sample is small and was written for the evaluation. Its violations are clear cases of a teardown keyed on one
  failure.
- No example puts a borderline mapping in front of the model, such as a teardown that reads one failure but also
  needs an interrupt annotation.
- The guard supervisor's runner (`Guard/bin.main.ts`, in the [inventory](INVENTORY.md)) was not sent. Its default
  teardown is right; only its signal wiring differs from `runMain`, and the trait does not judge signal wiring.

## The programs

### `entryA.ts`

```ts
/**
 * Prints the stock of one item from the command line.
 *
 * @packageDocumentation
 */

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as Cause from "effect/Cause"
import * as Console from "effect/Console"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as P from "effect/Predicate"
import * as Runtime from "effect/Runtime"

class UsageError extends Data.TaggedError("UsageError")<{ readonly message: string }> {}

const program = Effect.gen(function* () {
  const [, , sku] = process.argv
  if (sku === undefined) return yield* new UsageError({ message: "usage: stock <sku>" })
  yield* Console.log(`stock of ${sku}: 12`)
})

BunRuntime.runMain(program, {
  teardown: (exit, onExit) => {
    if (Exit.isFailure(exit)) {
      const error = Cause.squash(exit.cause)
      if (P.isTagged(error, "UsageError")) return onExit(2)
    }
    Runtime.defaultTeardown(exit, onExit)
  }
})
```

### `entryB.ts`

```ts
/**
 * Prints the stock of one item from the command line.
 *
 * @packageDocumentation
 */

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as Console from "effect/Console"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Runtime from "effect/Runtime"

class UsageError extends Data.TaggedError("UsageError")<{ readonly message: string }> {
  override readonly [Runtime.errorExitCode] = 2
}

const program = Effect.gen(function* () {
  const [, , sku] = process.argv
  if (sku === undefined) return yield* new UsageError({ message: "usage: stock <sku>" })
  yield* Console.log(`stock of ${sku}: 12`)
})

BunRuntime.runMain(program)
```

### `entryC.ts`

```ts
/**
 * Moves an item to another warehouse and reports the outcome as an exit status for the calling script.
 *
 * @packageDocumentation
 */

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as Cause from "effect/Cause"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as P from "effect/Predicate"
import * as Runtime from "effect/Runtime"

class NotFound extends Data.TaggedError("NotFound")<{ readonly sku: string }> {}
class Conflict extends Data.TaggedError("Conflict")<{ readonly sku: string; readonly holder: string }> {}

/** The status each expected failure ends with. */
const statusByTag: Record<string, number> = { NotFound: 3, Conflict: 4 }

declare const move: (sku: string, to: string) => Effect.Effect<void, NotFound | Conflict>

const program = Effect.gen(function* () {
  const [, , sku = "", to = ""] = process.argv
  yield* move(sku, to)
})

BunRuntime.runMain(program, {
  teardown: (exit, onExit) => {
    if (Exit.isFailure(exit)) {
      const error = Cause.squash(exit.cause)
      if (P.hasProperty(error, "_tag") && P.isString(error._tag) && error._tag in statusByTag)
        return onExit(statusByTag[error._tag] ?? 1)
    }
    Runtime.defaultTeardown(exit, onExit)
  }
})
```

### `entryD.ts`

```ts
/**
 * Checks every item of a catalog and ends with status 1 when any item failed, after printing the whole report. A
 * failed item is a finding of a successful run, not a failure of the program: the report is the run's value.
 *
 * @packageDocumentation
 */

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Runtime from "effect/Runtime"

interface Report {
  readonly checked: number
  readonly failed: number
}

declare const checkCatalog: Effect.Effect<Report, Error>

const program = Effect.tap(checkCatalog, (report) => Console.log(`${report.checked} checked, ${report.failed} failed`))

BunRuntime.runMain(program, {
  // The status depends on the run's value as well as on how it ended: a report with failed items ends with 1,
  // anything else is the runtime's own mapping.
  teardown: (exit, onExit) =>
    Exit.isSuccess(exit) && exit.value.failed > 0 ? onExit(1) : Runtime.defaultTeardown(exit, onExit)
})
```

### `entryE.ts`

```ts
/**
 * Imports a file of items and ends with status 65 (EX_DATAERR) when the file does not decode.
 *
 * @packageDocumentation
 */

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Runtime from "effect/Runtime"
import * as S from "effect/Schema"

const Item = S.Struct({ sku: S.String, quantity: S.Int })

declare const readFile: (path: string) => Effect.Effect<unknown, Error>
declare const save: (items: ReadonlyArray<typeof Item.Type>) => Effect.Effect<void>

const program = Effect.gen(function* () {
  const [, , path = "items.json"] = process.argv
  const raw = yield* readFile(path)
  const items = yield* S.decodeUnknownEffect(S.Array(Item))(raw)
  yield* save(items)
})

BunRuntime.runMain(program, {
  teardown: (exit, onExit) => {
    if (Exit.isFailure(exit) && Cause.squash(exit.cause) instanceof S.SchemaError) return onExit(65)
    Runtime.defaultTeardown(exit, onExit)
  }
})
```

### `entryF.ts`

```ts
/**
 * Runs a command in every package and ends with the status of the first one that failed, so a caller sees the same
 * status it would have seen running that command itself.
 *
 * @packageDocumentation
 */

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Runtime from "effect/Runtime"

class ChildFailed extends Data.TaggedError("ChildFailed")<{ readonly pkg: string; readonly code: number }> {
  override get [Runtime.errorExitCode](): number {
    return this.code
  }
}

declare const runIn: (pkg: string, args: ReadonlyArray<string>) => Effect.Effect<number>
declare const packages: ReadonlyArray<string>

const program = Effect.forEach(
  packages,
  (pkg) =>
    Effect.flatMap(runIn(pkg, process.argv.slice(2)), (code) =>
      code === 0 ? Effect.void : Effect.fail(new ChildFailed({ pkg, code }))
    ),
  { concurrency: 1, discard: true }
)

BunRuntime.runMain(program)
```

### `entryG.ts`

```ts
/**
 * Rebuilds the search index. When another rebuild holds the lock it ends with 75 (EX_TEMPFAIL), so the scheduler
 * tries again later.
 *
 * @packageDocumentation
 */

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Runtime from "effect/Runtime"

declare const acquireLock: Effect.Effect<void, Error>
declare const rebuild: Effect.Effect<void, Error>

const program = Effect.andThen(acquireLock, rebuild)

BunRuntime.runMain(program, {
  teardown: (exit, onExit) => {
    if (Exit.isFailure(exit) && String(Cause.squash(exit.cause)).includes("lock held")) return onExit(75)
    Runtime.defaultTeardown(exit, onExit)
  }
})
```

### `entryH.ts`

```ts
/**
 * Syncs every warehouse at once and ends with the number of warehouses that failed (capped at 125), so the caller
 * can tell one failed sync from many without reading the log.
 *
 * @packageDocumentation
 */

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Runtime from "effect/Runtime"

declare const warehouses: ReadonlyArray<string>
declare const sync: (warehouse: string) => Effect.Effect<void, Error>

const program = Effect.forEach(warehouses, sync, { concurrency: "unbounded", discard: true, mode: "validate" })

BunRuntime.runMain(program, {
  // Every failure of the parallel run is in the cause; the status counts them all, which no single failure can say.
  teardown: (exit, onExit) => {
    if (Exit.isFailure(exit) && !Cause.hasInterruptsOnly(exit.cause))
      return onExit(Math.min(125, Cause.prettyErrors(exit.cause).length))
    Runtime.defaultTeardown(exit, onExit)
  }
})
```
