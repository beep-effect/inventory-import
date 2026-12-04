/**
 * How wide one check run may go on the host it runs on: how many tasks turbo starts at once, and how many workers each
 * vitest run starts. Nothing bounded the product of the two: turbo's own ten tasks at once, each test run with a worker
 * per core, beside the linter and the type checker on every core, drove a 12-CPU host to a load of 27.
 *
 * Each width is taken, highest first, from: a value the caller gave (turbo's `--concurrency`), the environment
 * (`TURBO_CONCURRENCY`, `VITEST_MAX_WORKERS`, each on its own), the host's budget file
 * (`~/.config/beep/host-budget.json`, schema `fleet-host-budget/v1`), and last the host itself: the CPUs this process
 * may use (`os.availableParallelism()`, which honours a CPU quota and a cpuset) and its memory.
 *
 * Those widths are what one run may use when it is the only one. Check runs at the same time on one host share them:
 * a run that starts beside others takes its part of the CPUs (`sharedWidths`), so four runs on a 12-CPU host start two
 * tasks with one worker each and not three with three. A run whose caller named turbo's width is taken as it is.
 *
 * The one thing not to break: a value the caller or CI gave always wins, so CI's runs, which name both widths, are
 * what they were; and `VITEST_MAX_WORKERS` is let through by turbo without being hashed (`passThroughEnv`), so no
 * width enters a cache key.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "../../internal/identity.ts"

/** A count of at least one. */
const Count = S.Int.check(S.isGreaterThanOrEqualTo(1))

/**
 * A width as turbo's --concurrency and VITEST_MAX_WORKERS take it
 *
 * **Details**
 *
 * A width as turbo's `--concurrency` and vitest's `VITEST_MAX_WORKERS` both take it: a count of at least one, or a
 * share of the CPUs (`50%`).
 *
 * @category models
 */
export const WidthText = S.String.check(
  S.isPattern(/^[1-9][0-9]*%?$/, { expected: "a count of at least 1, or a percentage such as 50%" })
).pipe($I.annotate("WidthText", { description: "A width as turbo's --concurrency and VITEST_MAX_WORKERS take it" }))

/** A width as turbo and vitest take it. */
export type WidthText = typeof WidthText.Type

/** The encoded value of `WidthText`, written out. */
export declare namespace WidthText {
  export type Encoded = string
}

/**
 * A worker count as vitest reads VITEST_MAX_WORKERS: no percentage
 *
 * **Details**
 *
 * A worker count as vitest reads `VITEST_MAX_WORKERS`: a count of at least one, and no percentage. Vitest reads the
 * variable with `Number.parseInt`, after its own handling of a percentage, so `50%` would start fifty workers, not half
 * the CPUs.
 *
 * @category models
 */
export const WorkerCountText = S.String.check(
  S.isPattern(/^[1-9][0-9]*$/, { expected: "a count of at least 1 (vitest reads no percentage from the variable)" })
).pipe(
  $I.annotate("WorkerCountText", {
    description: "A worker count as vitest reads VITEST_MAX_WORKERS: no percentage"
  })
)

/** A worker count as vitest reads `VITEST_MAX_WORKERS`. */
export type WorkerCountText = typeof WorkerCountText.Type

/** The encoded value of `WorkerCountText`, written out. */
export declare namespace WorkerCountText {
  export type Encoded = string
}

/**
 * A width of a check run and where it came from
 *
 * **Details**
 *
 * One width of a check run and where it came from, highest first: the caller's own (`--concurrency` as written, which
 * turbo reads), a variable of the environment, the host's budget file, or derived from the host; or this run's part
 * of one of the last three, when check runs share the host.
 *
 * @category models
 */
export const Width = S.TaggedUnion({
  Caller: { text: S.String.pipe(S.annotateKey({ description: "The caller's --concurrency, as it was written" })) },
  Environment: {
    variable: S.String.pipe(S.annotateKey({ description: "The variable that gave it" })),
    text: WidthText.pipe(S.annotateKey({ description: "The variable's value" }))
  },
  HostFile: { count: Count.pipe(S.annotateKey({ description: "The width ~/.config/beep/host-budget.json gives" })) },
  Derived: {
    count: Count.pipe(S.annotateKey({ description: "The width derived from this process's CPUs and memory" }))
  },
  Shared: {
    count: Count.pipe(S.annotateKey({ description: "This run's part of the width one run alone would use" })),
    runs: Count.pipe(S.annotateKey({ description: "The check runs on the host it is shared between, this one too" }))
  }
}).pipe($I.annotate("Width", { description: "A width of a check run and where it came from" }))

/** A width of a check run and where it came from. */
export type Width = typeof Width.Type

/** The encoded value of `Width`, written out. */
export declare namespace Width {
  export type Caller = Extract<Width, { readonly _tag: "Caller" }>
  export namespace Caller {
    export interface Encoded {
      readonly _tag: "Caller"
      readonly text: string
    }
  }
  export type Environment = Extract<Width, { readonly _tag: "Environment" }>
  export namespace Environment {
    export interface Encoded {
      readonly _tag: "Environment"
      readonly variable: string
      readonly text: string
    }
  }
  export type HostFile = Extract<Width, { readonly _tag: "HostFile" }>
  export namespace HostFile {
    export interface Encoded {
      readonly _tag: "HostFile"
      readonly count: number
    }
  }
  export type Derived = Extract<Width, { readonly _tag: "Derived" }>
  export namespace Derived {
    export interface Encoded {
      readonly _tag: "Derived"
      readonly count: number
    }
  }
  export type Shared = Extract<Width, { readonly _tag: "Shared" }>
  export namespace Shared {
    export interface Encoded {
      readonly _tag: "Shared"
      readonly count: number
      readonly runs: number
    }
  }
  export type Encoded = Caller.Encoded | Environment.Encoded | HostFile.Encoded | Derived.Encoded | Shared.Encoded
}

/** A width as the tool is given it. */
export const widthText: (width: Width) => string = Width.match({
  Caller: ({ text }) => text,
  Environment: ({ text }) => text,
  HostFile: ({ count }) => `${count}`,
  Derived: ({ count }) => `${count}`,
  Shared: ({ count }) => `${count}`
})

/** Where a width came from, in words. */
const widthSource: (width: Width) => string = Width.match({
  Caller: () => "--concurrency",
  Environment: ({ variable }) => variable,
  HostFile: () => "~/.config/beep/host-budget.json",
  Derived: () => "derived from this host",
  Shared: ({ runs }) => `this run's part, ${runs} check runs share this host`
})

/**
 * The host's budget file, fleet-host-budget/v1
 *
 * **Details**
 *
 * The host's budget file, `~/.config/beep/host-budget.json`, as the fleet's host budget writes it
 * (`fleet-host-budget/v1`): only the two widths of a check run are read, the rest of it is the host's own record.
 *
 * @category models
 */
export class HostBudgetFile extends S.Opaque<HostBudgetFile, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: the fleet host budget file's format name, written by the fleet's tool
    schema: S.Literal("fleet-host-budget/v1").pipe(S.annotateKey({ description: "The file's format" })),
    budget: S.Struct({
      turbo_concurrency: Count.pipe(S.annotateKey({ description: "How many tasks turbo starts at once" })),
      vitest_max_workers: Count.pipe(S.annotateKey({ description: "How many workers each vitest run starts" }))
    }).pipe(S.annotateKey({ description: "The widths of one check run on this host" }))
  }).pipe($I.annotate("HostBudgetFile", { description: "The host's budget file, fleet-host-budget/v1" }))
) {}

/** The encoded value of `HostBudgetFile`, written out. */
export declare namespace HostBudgetFile {
  export interface Encoded {
    readonly schema: "fleet-host-budget/v1"
    readonly budget: {
      readonly turbo_concurrency: number
      readonly vitest_max_workers: number
    }
  }
}

/**
 * What the host says about a check run's widths
 *
 * **Details**
 *
 * What the host says about a check run's widths, each already decoded: the two variables when set to a width, the
 * budget file when it is there and valid, and the CPUs and memory this process may use.
 *
 * @category models
 */
export class HostReadings extends S.Opaque<HostReadings, { readonly brand: unique symbol }>()(
  S.Struct({
    turboVariable: WidthText.pipe(
      S.annotateKey({ description: "TURBO_CONCURRENCY, when it is set to a width" }),
      S.OptionFromOptionalKey
    ),
    vitestVariable: WorkerCountText.pipe(
      S.annotateKey({
        description: "VITEST_MAX_WORKERS, when it is set to a count (vitest reads no percentage there)"
      }),
      S.OptionFromOptionalKey
    ),
    file: HostBudgetFile.pipe(
      S.annotateKey({ description: "The host's budget file, when it is there and valid" }),
      S.OptionFromOptionalKey
    ),
    cpus: Count.pipe(S.annotateKey({ description: "The CPUs this process may use: os.availableParallelism()" })),
    memoryBytes: S.Finite.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "The host's memory in bytes: os.totalmem()" })
    )
  }).pipe($I.annotate("HostReadings", { description: "What the host says about a check run's widths" }))
) {}

/** The encoded value of `HostReadings`, written out. */
export declare namespace HostReadings {
  export interface Encoded {
    readonly turboVariable?: string
    readonly vitestVariable?: string
    readonly file?: HostBudgetFile.Encoded
    readonly cpus: number
    readonly memoryBytes: number
  }
}

/**
 * The two widths of one check run
 *
 * **Details**
 *
 * The two widths of one check run: the tasks turbo starts at once, and the workers each vitest run starts.
 *
 * @category models
 */
export class CheckWidths extends S.Opaque<CheckWidths, { readonly brand: unique symbol }>()(
  S.Struct({
    turbo: Width.pipe(S.annotateKey({ description: "How many tasks turbo starts at once" })),
    vitest: Width.pipe(S.annotateKey({ description: "How many workers each vitest run starts" }))
  }).pipe($I.annotate("CheckWidths", { description: "The two widths of one check run" }))
) {}

/** The encoded value of `CheckWidths`, written out. */
export declare namespace CheckWidths {
  export interface Encoded {
    readonly turbo: Width.Encoded
    readonly vitest: Width.Encoded
  }
}

const gib = 1024 ** 3
/** Memory kept for the host before any worker: the base of the memory bound. */
const memoryBaseGib = 4
/** Memory one worker is given. */
const memoryPerWorkerGib = 1.5
/** The most CPUs one check run uses, however large the host. */
const runCeiling = 16

/**
 * The widths derived from the host, the fleet's own derivation, which writes the host's budget file: a reserve
 * of 15% of the CPUs (at least one) is left to the host, a run uses at most the rest, about 1.5 GiB a worker past 4
 * GiB, and 16 CPUs; turbo starts about the square root of that, and each vitest run shares the rest.
 *
 * **Example** (Sizing workers from CPU and memory limits)
 *
 * ```ts
 * import { derivedWidths } from "./HostBudget.schema.ts"
 *
 * derivedWidths({ cpus: 12, memoryBytes: 48 * 1024 ** 3 }) // => { turbo: 3, vitest: 3 }
 * ```
 */
export const derivedWidths = (host: { readonly cpus: number; readonly memoryBytes: number }) => {
  const reserve = Math.max(1, Math.ceil(0.15 * host.cpus))
  const pool = Math.max(1, host.cpus - reserve)
  const byMemory = Math.max(2, Math.floor((host.memoryBytes / gib - memoryBaseGib) / memoryPerWorkerGib))
  const run = Math.min(pool, byMemory, runCeiling)
  const turbo = Math.max(2, Math.floor(Math.sqrt(run) + 0.5))
  return { turbo, vitest: Math.max(1, Math.floor(run / turbo)) }
}

/** The caller's own `--concurrency`, as `--concurrency=<n>` or `--concurrency <n>`; the last one, as turbo takes it. */
export const callerConcurrency = (args: ReadonlyArray<string>): O.Option<string> =>
  A.findLast(args, (arg, index): O.Option<string> =>
    Str.startsWith("--concurrency=")(arg)
      ? O.some(Str.slice("--concurrency=".length)(arg))
      : arg === "--concurrency"
        ? A.get(args, index + 1)
        : O.none()
  )

/**
 * The two widths of a check run whose turbo words are `args`, from what the host says, each by the precedence above:
 * the caller's `--concurrency`, then the environment, then the host's budget file, then the host itself.
 */
export const checkWidths = (input: { readonly args: ReadonlyArray<string>; readonly host: HostReadings }) => {
  const derived = derivedWidths(input.host)
  const turbo = O.firstSomeOf([
    O.map(callerConcurrency(input.args), (text) => Width.cases.Caller.make({ text })),
    O.map(input.host.turboVariable, (text) => Width.cases.Environment.make({ variable: "TURBO_CONCURRENCY", text })),
    O.map(input.host.file, (file) => Width.cases.HostFile.make({ count: file.budget.turbo_concurrency }))
  ])
  const vitest = O.firstSomeOf([
    O.map(input.host.vitestVariable, (text) => Width.cases.Environment.make({ variable: "VITEST_MAX_WORKERS", text })),
    O.map(input.host.file, (file) => Width.cases.HostFile.make({ count: file.budget.vitest_max_workers }))
  ])
  return CheckWidths.make({
    turbo: O.getOrElse(turbo, () => Width.cases.Derived.make({ count: derived.turbo })),
    vitest: O.getOrElse(vitest, () => Width.cases.Derived.make({ count: derived.vitest }))
  })
}

/** A width as a count, when it is one: a percentage, and a caller's width that is no count, are none. */
const widthCount = (width: Width): O.Option<number> =>
  O.flatMap(S.decodeOption(WorkerCountText)(widthText(width)), S.decodeOption(S.NumberFromString.check(S.isInt())))

/**
 * The widths of a run that starts beside others: `runs` check runs are on the host, this one too, and each takes its
 * part of the CPUs one run alone would use (turbo's width times vitest's). Turbo starts about the square root of the
 * part (at least two tasks, so a check and a lint still go side by side) and each vitest run shares the rest; neither
 * width is ever raised. A run alone, a run whose caller named turbo's width, and a width that is a percentage are
 * taken as they are.
 *
 * @example sharedWidths({ widths: threeByThree, runs: 2 }) // turbo 2, vitest 2
 * @example sharedWidths({ widths: threeByThree, runs: 4 }) // turbo 2, vitest 1
 */
export const sharedWidths = (input: { readonly widths: CheckWidths; readonly runs: number }): CheckWidths => {
  const { widths, runs } = input
  if (runs <= 1 || Width.guards.Caller(widths.turbo)) return widths
  return O.getOrElse(
    O.zipWith(widthCount(widths.turbo), widthCount(widths.vitest), (turbo, vitest) => {
      const part = Math.max(1, Math.floor((turbo * vitest) / runs))
      const sharedTurbo = Math.min(turbo, Math.max(2, Math.floor(Math.sqrt(part) + 0.5)))
      const sharedVitest = Math.min(vitest, Math.max(1, Math.floor(part / sharedTurbo)))
      return CheckWidths.make({
        turbo: sharedTurbo < turbo ? Width.cases.Shared.make({ count: sharedTurbo, runs }) : widths.turbo,
        vitest: sharedVitest < vitest ? Width.cases.Shared.make({ count: sharedVitest, runs }) : widths.vitest
      })
    }),
    () => widths
  )
}

/** The words turbo is given for its width: none when the caller gave its own, which turbo already reads. */
export const turboWidthArgs = (widths: CheckWidths): ReadonlyArray<string> =>
  Width.guards.Caller(widths.turbo) ? [] : [`--concurrency=${widthText(widths.turbo)}`]

/**
 * The variables every task of the run is given: `VITEST_MAX_WORKERS`, unless it already came from the environment,
 * which the task inherits as it is. Turbo lets it through without hashing it (`passThroughEnv` in `turbo.json`).
 */
export const vitestWidthEnv = (widths: CheckWidths): Readonly<Record<string, string>> =>
  Width.guards.Environment(widths.vitest) ? {} : { VITEST_MAX_WORKERS: widthText(widths.vitest) }

/** One sentence saying how wide the run goes and where each width came from. */
export const widthsSentence = (widths: CheckWidths): string =>
  `Check width: turbo runs ${widthText(widths.turbo)} tasks at once (${widthSource(widths.turbo)}), each vitest run ${widthText(widths.vitest)} workers (${widthSource(widths.vitest)}).`
