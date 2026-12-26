/**
 * How wide one check run may go on the host it runs on: how many tasks turbo starts at once, and how many workers each
 * vitest run starts. Nothing bounded the product of the two: turbo's own ten tasks at once, each test run with a worker
 * per core, beside the linter and the type checker on every core, drove a 12-CPU host to a load of 27.
 *
 * **Details**
 *
 * Each width is taken, highest first, from: a value the caller gave (turbo's `--concurrency`), the environment
 * (`TURBO_CONCURRENCY`, `VITEST_MAX_WORKERS`, each on its own), the host's budget file
 * (`~/.config/beep/host-budget.json`, schema `fleet-host-budget/v1`), and last the host itself: the CPUs this process
 * may use (`os.availableParallelism()`, which honours a CPU quota and a cpuset) and its memory.
 *
 * A host slot gives one run those widths. Without slots or after the hour limit, runs share them:
 * a run that starts beside others takes its part of the CPUs (`sharedWidths`), so four runs on a 12-CPU host start two
 * tasks with one worker each and not three with three. A run that starts several turbo runs side by side (`check
 * laws`) is one run whose turbo runs split its part. A run whose caller named turbo's width is taken as it is.
 *
 * A ceiling is not a width the caller names: `BEEP_TURBO_CEILING` and `BEEP_VITEST_CEILING` are maxima, which the
 * environment, the budget file and the sharing may lower and never raise. They are applied after the sharing
 * (`ceilingWidths`), so a run gets the lower of its ceiling and its part of the host. The pre-push hook gives them to
 * its steps in place of exact widths, with the budget file and the push's own run named by path (`BEEP_HOST_BUDGET`,
 * `BEEP_HOST_RUN`), since its steps run with a home of their own.
 *
 * Host admission counts memory too: a run writes the most it expects to hold in its run file, and starts beside others
 * only when that fits in what they will leave (`RunClaim`).
 *
 * After host admission a run waits for memory: while the host's
 * available memory is under a floor (`memoryBudget.floor`, 24 GiB on the workstation, `BEEP_MEMORY_FLOOR_GIB` to name
 * another), a run waits before it starts and says so; once it starts, turbo starts no more tasks at once than the
 * memory above the floor carries at what one task was measured to hold (`memoryBudget.perTask`, `memoryWidths`).
 * On CI no floor holds a run unless the variable names one, and then for at most
 * `ciMemoryWaitLimit`.
 *
 * Explicit caller widths bypass the host ceilings. A law partition may still lower Turbo's final width.
 * `VITEST_MAX_WORKERS` is let through by turbo without being hashed
 * (`passThroughEnv`), as are the host registration and budget paths, so no width enters a cache key.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { Unencodable } from "../../Cli.errors.ts"
import { $I } from "../../internal/identity.ts"
import { HostMemory } from "./ProcessTable.schema.ts"

/** A count of at least one. */
const Count = S.Int.check(S.isGreaterThanOrEqualTo(1))

// Turbo 2.11.17, crates/turborepo-run-opts/src/lib.rs, parse_concurrency.
// Keep the pattern visible to schema-derived generators. A nonzero digit in the mantissa excludes zero.
// The numeric filter also rejects decimal exponents that overflow or underflow a finite positive number.
const widthPattern = /^(?:[1-9][0-9]*|\+?(?:0*[1-9][0-9]*(?:\.[0-9]*)?|0*\.0*[1-9][0-9]*)(?:[eE][+-]?[0-9]+)?%)$/
const positivePercent = S.decodeOption(S.FiniteFromString.check(S.isGreaterThan(0)))
const percentageOf = (text: string): O.Option<number> =>
  Str.endsWith("%")(text) && widthPattern.test(text) ? positivePercent(Str.slice(0, -1)(text)) : O.none()

/**
 * A Turbo task count or positive percentage of available CPUs
 *
 * **Details**
 *
 * A width as Turbo reads `--concurrency` or `TURBO_CONCURRENCY`: a count of at least one, or a share of the CPUs (`50.5%`).
 *
 * @see {@link WidthText.Encoded} for the width text supplied as a string
 * @category models
 */
export const WidthText = S.String.check(
  S.isPattern(widthPattern),
  S.makeFilter((text: string) => !Str.endsWith("%")(text) || O.isSome(percentageOf(text)), {
    expected: "a count of at least 1, or a finite positive percentage such as 50.5%"
  })
).pipe($I.annotate("WidthText", { description: "A Turbo task count or positive percentage of available CPUs" }))

export type WidthText = typeof WidthText.Type

export declare namespace WidthText {
  /**
   * `WidthText` as it is written.
   *
   * @see {@link WidthText} for the schema that checks the width text supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A worker count as vitest reads VITEST_MAX_WORKERS: no percentage
 *
 * **Details**
 *
 * A count of at least one. Vitest reads the variable with `Number.parseInt`, after its own handling of a percentage,
 * so `50%` would start fifty workers, not half the CPUs.
 *
 * @see {@link WorkerCountText.Encoded} for the worker count text supplied as a string
 * @category models
 */
export const WorkerCountText = S.String.check(
  S.isPattern(/^[1-9][0-9]*$/, { expected: "a count of at least 1 (vitest reads no percentage from the variable)" })
).pipe(
  $I.annotate("WorkerCountText", {
    description: "A worker count as vitest reads VITEST_MAX_WORKERS: no percentage"
  }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type WorkerCountText = typeof WorkerCountText.Type

export declare namespace WorkerCountText {
  /**
   * `WorkerCountText` as it is written.
   *
   * @see {@link WorkerCountText} for the schema that checks the worker count text supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A width a caller names as a maximum: a count, no percentage
 *
 * **Details**
 *
 * `BEEP_TURBO_CEILING` and `BEEP_VITEST_CEILING` are read as this: a count of at least one, which only lowers a width.
 *
 * @see {@link CeilingText.Encoded} for the ceiling text supplied as a string
 * @see {@link Width} for how the ceiling limits parallelism
 * @category models
 */
export const CeilingText = S.String.check(
  S.isPattern(/^[1-9][0-9]*$/, { expected: "a count of at least 1 (a ceiling is no percentage)" })
).pipe($I.annotate("CeilingText", { description: "A width a caller names as a maximum: a count, no percentage" }))

export type CeilingText = typeof CeilingText.Type

export declare namespace CeilingText {
  /**
   * `CeilingText` as it is written.
   *
   * @see {@link CeilingText} for the schema that checks the ceiling text supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A memory floor as BEEP_MEMORY_FLOOR_GIB gives it: GiB, a whole number or one with a fraction
 *
 * **Details**
 *
 * `0` turns the floor off. `24`, `12.5` and `0` are floors; `24G`, `-1` and `24 GiB` are not, and are said and passed over.
 *
 * @see {@link MemoryFloorText.Encoded} for the memory floor text supplied as a string
 * @see {@link MemoryFloor} for how the environment setting affects the reserve
 * @category models
 */
export const MemoryFloorText = S.String.check(
  S.isPattern(/^[0-9]+(\.[0-9]+)?$/, { expected: "GiB as a number, such as 24 or 12.5; 0 turns the floor off" })
).pipe(
  $I.annotate("MemoryFloorText", {
    description: "A memory floor as BEEP_MEMORY_FLOOR_GIB gives it: GiB, a whole number or one with a fraction"
  })
)

export type MemoryFloorText = typeof MemoryFloorText.Type

export declare namespace MemoryFloorText {
  /**
   * `MemoryFloorText` as it is written.
   *
   * @see {@link MemoryFloorText} for the schema that checks the memory floor text supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The variables a check run reads besides `TURBO_CONCURRENCY` and `VITEST_MAX_WORKERS`: the budget file's path, the
 * run file that already counts this run (a push's), the two ceilings, and the memory floor in GiB.
 *
 * **Details**
 *
 * Turbo passes the run, slot and budget paths to nested checks without hashing them.
 *
 * @category constants
 */
export const hostVariables = {
  budget: "BEEP_HOST_BUDGET",
  run: "BEEP_HOST_RUN",
  slot: "BEEP_HOST_SLOT",
  turboCeiling: "BEEP_TURBO_CEILING",
  vitestCeiling: "BEEP_VITEST_CEILING",
  memoryFloor: "BEEP_MEMORY_FLOOR_GIB"
} as const

/**
 * The name of a check run's file among the host's runs: its process id and a random word
 *
 * **Details**
 *
 * It reads `<pid>-<random>`. A file named otherwise is no run's, and `BEEP_HOST_RUN` naming one is passed over.
 *
 * @see {@link RunFileName.Encoded} for the run file name supplied as a string
 * @category models
 */
export const RunFileName = S.String.check(
  S.isPattern(/^[0-9]+-[0-9a-z]+$/, { expected: "a run file's name, <pid>-<random>" })
).pipe(
  $I.annotate("RunFileName", {
    description: "The name of a check run's file among the host's runs: its process id and a random word"
  }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type RunFileName = typeof RunFileName.Type
export declare namespace RunFileName {
  /**
   * `RunFileName` as it is written.
   *
   * @see {@link RunFileName} for the schema that checks the run file name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The name of the folder the host's check runs are counted in, under `$HOME/.cache/beep`.
 *
 * @category constants
 */
export const runsFolderName = "host-runs"

/**
 * One figure of the memory budget, in GiB, with where it comes from
 *
 * **Details**
 *
 * `source` says what the number rests on, a decision or a measurement, so the one who changes it knows what to read
 * first.
 *
 * @see {@link MemoryFigure.Encoded} for the `gib` and `source` fields
 * @category models
 */
export class MemoryFigure extends S.Opaque<MemoryFigure, { readonly brand: unique symbol }>()(
  S.Struct({
    gib: S.Finite.check(S.isGreaterThan(0)).pipe(S.annotateKey({ description: "The figure, in GiB" })),
    source: S.String.pipe(S.annotateKey({ description: "What the figure rests on, in words" }))
  }).pipe(
    $I.annotate("MemoryFigure", { description: "One figure of the memory budget, in GiB, with where it comes from" })
  )
) {}

export declare namespace MemoryFigure {
  /**
   * `MemoryFigure` as it is written.
   *
   * @see {@link MemoryFigure} for the schema that checks the `gib` and `source` fields
   * @category models
   */
  export interface Encoded {
    readonly gib: number
    readonly source: string
  }
}

/**
 * The memory a check run is bounded by: the floor it waits above, and what one turbo task holds
 *
 * **Details**
 *
 * A run starts while the host's available memory is at or above `floor`; under it, the run waits and says so. Once it
 * starts, turbo starts no more tasks at once than the memory above the floor carries at `perTask` each. Beside other
 * runs it starts only when what it expects to hold fits with `spare` left over, and a run that says nothing of what it
 * expects is taken to hold `unmeasured`.
 *
 * @see {@link MemoryBudget.Encoded} for fields such as `floor` and `perTask`
 * @category models
 */
export class MemoryBudget extends S.Opaque<MemoryBudget, { readonly brand: unique symbol }>()(
  S.Struct({
    floor: MemoryFigure.pipe(
      S.annotateKey({ description: "The available memory under which a run waits; BEEP_MEMORY_FLOOR_GIB overrides it" })
    ),
    perTask: MemoryFigure.pipe(S.annotateKey({ description: "What one turbo task of a check was measured to hold" })),
    spare: MemoryFigure.pipe(
      S.annotateKey({ description: "The memory left for the rest of the host when a run starts beside others" })
    ),
    unmeasured: MemoryFigure.pipe(
      S.annotateKey({ description: "The most a run is taken to hold when no earlier run of its kind was measured" })
    )
  }).pipe(
    $I.annotate("MemoryBudget", {
      description: "The memory a check run is bounded by: the floor it waits above, and what one turbo task holds"
    })
  )
) {}

export declare namespace MemoryBudget {
  /**
   * `MemoryBudget` as it is written.
   *
   * @see {@link MemoryBudget} for the schema that checks fields such as `floor` and `perTask`
   * @category models
   */
  export interface Encoded {
    readonly floor: MemoryFigure.Encoded
    readonly perTask: MemoryFigure.Encoded
    readonly spare: MemoryFigure.Encoded
    readonly unmeasured: MemoryFigure.Encoded
  }
}

/**
 * The memory budget of a check run on the workstation: the one place its figures are set.
 *
 * **Details**
 *
 * The floor is the 24 GiB proposed for the workstation when runs were let wait for memory. The figure a task holds is
 * the baseline's first pass: a one-file `check:changed` held 9.1 GiB private at the median of ten runs at three turbo
 * tasks. A later measurement replaces it here, and nowhere else.
 *
 * @category constants
 */
export const memoryBudget: MemoryBudget = MemoryBudget.make({
  floor: MemoryFigure.make({
    gib: 24,
    source:
      "the floor proposed for the workstation by the decision of 2026-12-04, A check waits only when memory is short"
  }),
  perTask: MemoryFigure.make({
    gib: 3,
    source:
      "the baseline's first pass: a one-file check:changed held 9.1 GiB private at the median of ten runs, 10.8 GiB at most, at three turbo tasks: about 3 GiB a task, 3.6 at most"
  }),
  spare: MemoryFigure.make({
    gib: 8,
    source: "room for the editors, agents and servers beside the checks to grow while the runs go on"
  }),
  unmeasured: MemoryFigure.make({
    gib: 12,
    source: "above the median peak of the recorded check:changed runs, 10.4 GiB over 415 runs"
  })
})

/**
 * How often a run waiting for memory reads it again.
 *
 * @category constants
 */
export const memoryPollEvery = Duration.seconds(5)

/**
 * The longest a run on CI waits for memory before it starts anyway, saying so: CI never waits forever.
 *
 * @category constants
 */
export const ciMemoryWaitLimit = Duration.minutes(10)

/**
 * The memory floor a check run waits above, and where it came from
 *
 * **Details**
 *
 * The workstation's floor (`memoryBudget.floor`), the one `BEEP_MEMORY_FLOOR_GIB` gives, or none, with why: on CI
 * unless the variable names one, the variable at `0`, the host's memory unread, or a floor at or above all the host's
 * memory, which waiting could never meet.
 *
 * @see {@link MemoryFloor.Encoded} for the input alternatives including `Budget.Encoded` and `Environment.Encoded`
 * @see {@link MemoryBudget} for the floor specified by the workstation
 * @category models
 */
export const MemoryFloor = S.TaggedUnion({
  Budget: { gib: S.Finite.pipe(S.annotateKey({ description: "The workstation's floor, from memoryBudget" })) },
  Environment: { gib: S.Finite.pipe(S.annotateKey({ description: "The floor BEEP_MEMORY_FLOOR_GIB gives" })) },
  Off: { reason: S.String.pipe(S.annotateKey({ description: "Why no floor holds this run, in words" })) }
}).pipe(
  $I.annotate("MemoryFloor", { description: "The memory floor a check run waits above, and where it came from" }),
  withStatics((schema) => ({
    /**
     * The floor in GiB, when one holds the run.
     *
     * @category getters
     */
    floorGibOf: schema.match({
      Budget: ({ gib }) => O.some(gib),
      Environment: ({ gib }) => O.some(gib),
      Off: () => O.none()
    }),
    /** The floor in words, with where it came from. */
    floorWords: schema.match({
      Budget: ({ gib }) => `the floor of ${gib} GiB (the workstation's; ${hostVariables.memoryFloor} overrides it)`,
      Environment: ({ gib }) => `the floor of ${gib} GiB (${hostVariables.memoryFloor})`,
      Off: ({ reason }) => `no memory floor (${reason})`
    })
  }))
)

export type MemoryFloor = typeof MemoryFloor.Type

export declare namespace MemoryFloor {
  /**
   * `MemoryFloor`'s Budget case.
   *
   * @category models
   */
  export type Budget = Extract<MemoryFloor, { readonly _tag: "Budget" }>
  /**
   * `MemoryFloor`'s Budget case as it is written.
   *
   * @category models
   */
  export namespace Budget {
    /**
     * `MemoryFloor`'s Budget case as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Budget"
      readonly gib: number
    }
  }
  /**
   * `MemoryFloor`'s Environment case.
   *
   * @category models
   */
  export type Environment = Extract<MemoryFloor, { readonly _tag: "Environment" }>
  /**
   * `MemoryFloor`'s Environment case as it is written.
   *
   * @category models
   */
  export namespace Environment {
    /**
     * `MemoryFloor`'s Environment case as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Environment"
      readonly gib: number
    }
  }
  /**
   * `MemoryFloor`'s Off case.
   *
   * @category models
   */
  export type Off = Extract<MemoryFloor, { readonly _tag: "Off" }>
  /**
   * `MemoryFloor`'s Off case as it is written.
   *
   * @category models
   */
  export namespace Off {
    /**
     * `MemoryFloor`'s Off case as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Off"
      readonly reason: string
    }
  }
  /**
   * `MemoryFloor` as it is written.
   *
   * @see {@link MemoryFloor} for the schema that distinguishes the cases including `Budget.Encoded` and `Environment.Encoded`
   * @category models
   */
  export type Encoded = Budget.Encoded | Environment.Encoded | Off.Encoded
}

/**
 * A width of a check run and where it came from
 *
 * **Details**
 *
 * Highest first: the caller's own (`--concurrency` as written, which turbo reads), a variable of the environment, the
 * host's budget file, or derived from the host; or this run's part of one of the last three, when check runs share the
 * host; or a ceiling the caller named, when it is lower; or the tasks the memory above the floor carries, when that is lower.
 *
 * @see {@link Width.Encoded} for the input alternatives including `Caller.Encoded` and `Environment.Encoded`
 * @see {@link HostBudgetFile} for the file that supplies the host limit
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
    runs: Count.pipe(S.annotateKey({ description: "The check runs on the host it is shared between, this one too" })),
    lanes: Count.pipe(
      S.annotateKey({
        description: "The turbo runs of this check run side by side, which split its part; 1 when absent"
      }),
      S.withConstructorDefault(Effect.succeed(1)),
      S.withDecodingDefaultTypeKey(Effect.succeed(1))
    )
  },
  Ceiling: {
    variable: S.String.pipe(S.annotateKey({ description: "The variable that named the ceiling" })),
    count: Count.pipe(S.annotateKey({ description: "The caller's maximum, lower than the width it replaced" }))
  },
  Memory: {
    count: Count.pipe(
      S.annotateKey({ description: "The tasks the memory above the floor carries, lower than the width it replaced" })
    ),
    perTaskGib: S.Finite.pipe(S.annotateKey({ description: "What one task was taken to hold, in GiB" }))
  }
}).pipe(
  $I.annotate("Width", { description: "A width of a check run and where it came from" }),
  withStatics((schema) => ({
    /**
     * A width as the tool is given it: a count, or a percentage as the caller or the environment wrote it.
     *
     * @category converting
     */
    widthText: schema.match({
      Caller: ({ text }) => text,
      Environment: ({ text }) => text,
      HostFile: ({ count }) => `${count}`,
      Derived: ({ count }) => `${count}`,
      Shared: ({ count }) => `${count}`,
      Ceiling: ({ count }) => `${count}`,
      Memory: ({ count }) => `${count}`
    }),
    /** Where a width came from, in words. */
    widthSource: schema.match({
      Caller: () => "--concurrency",
      Environment: ({ variable }) => variable,
      HostFile: () => "the host's budget file",
      Derived: () => "derived from this host",
      Shared: ({ runs, lanes }) => {
        const host = runs === 1 ? "alone on this host" : `${runs} check runs share this host`
        return lanes === 1
          ? `this run's part, ${host}`
          : `this run's part, ${host}, split between ${lanes} turbo runs of it`
      },
      Ceiling: ({ count, variable }) => `at most ${count} by ${variable}`,
      Memory: ({ count, perTaskGib }) =>
        `at most ${count} by the memory above the floor, about ${perTaskGib} GiB a task`
    })
  }))
)

export type Width = typeof Width.Type

export declare namespace Width {
  /**
   * `Width`'s Caller case.
   *
   * @category models
   */
  export type Caller = Extract<Width, { readonly _tag: "Caller" }>
  /**
   * `Width`'s Caller case as it is written.
   *
   * @category models
   */
  export namespace Caller {
    /**
     * `Width`'s Caller case as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Caller"
      readonly text: string
    }
  }
  /**
   * `Width`'s Environment case.
   *
   * @category models
   */
  export type Environment = Extract<Width, { readonly _tag: "Environment" }>
  /**
   * `Width`'s Environment case as it is written.
   *
   * @category models
   */
  export namespace Environment {
    /**
     * `Width`'s Environment case as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Environment"
      readonly variable: string
      readonly text: string
    }
  }
  /**
   * `Width`'s HostFile case.
   *
   * @category models
   */
  export type HostFile = Extract<Width, { readonly _tag: "HostFile" }>
  /**
   * `Width`'s HostFile case as it is written.
   *
   * @category models
   */
  export namespace HostFile {
    /**
     * `Width`'s HostFile case as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "HostFile"
      readonly count: number
    }
  }
  /**
   * `Width`'s Derived case.
   *
   * @category models
   */
  export type Derived = Extract<Width, { readonly _tag: "Derived" }>
  /**
   * `Width`'s Derived case as it is written.
   *
   * @category models
   */
  export namespace Derived {
    /**
     * `Width`'s Derived case as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Derived"
      readonly count: number
    }
  }
  /**
   * `Width`'s Shared case.
   *
   * @category models
   */
  export type Shared = Extract<Width, { readonly _tag: "Shared" }>
  /**
   * `Width`'s Shared case as it is written.
   *
   * @category models
   */
  export namespace Shared {
    /**
     * `Width`'s Shared case as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Shared"
      readonly count: number
      readonly runs: number
      readonly lanes?: number
    }
  }
  /**
   * `Width`'s Ceiling case.
   *
   * @category models
   */
  export type Ceiling = Extract<Width, { readonly _tag: "Ceiling" }>
  /**
   * `Width`'s Ceiling case as it is written.
   *
   * @category models
   */
  export namespace Ceiling {
    /**
     * `Width`'s Ceiling case as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Ceiling"
      readonly variable: string
      readonly count: number
    }
  }
  /**
   * `Width`'s Memory case.
   *
   * @category models
   */
  export type Memory = Extract<Width, { readonly _tag: "Memory" }>
  /**
   * `Width`'s Memory case as it is written.
   *
   * @category models
   */
  export namespace Memory {
    /**
     * `Width`'s Memory case as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Memory"
      readonly count: number
      readonly perTaskGib: number
    }
  }
  /**
   * `Width` as it is written.
   *
   * @see {@link Width} for the schema that distinguishes the cases including `Caller.Encoded` and `Environment.Encoded`
   * @category models
   */
  export type Encoded =
    | Caller.Encoded
    | Environment.Encoded
    | HostFile.Encoded
    | Derived.Encoded
    | Shared.Encoded
    | Ceiling.Encoded
    | Memory.Encoded
}

/**
 * The host's budget file, fleet-host-budget/v1
 *
 * **Details**
 *
 * The file under the home's `.config/beep`, as the fleet's host budget writes it: the two widths of a check run
 * and, when present, the CPU counts that determine how many runs may start.
 *
 * @see {@link HostBudgetFile.Encoded} for the `schema` and `budget` fields
 * @category models
 */
export class HostBudgetFile extends S.Opaque<HostBudgetFile, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: the fleet host budget file's format name, written by the fleet's tool
    schema: S.Literal("fleet-host-budget/v1").pipe(S.annotateKey({ description: "The file's format" })),
    budget: S.Struct({
      agent_pool_cpus: Count.pipe(
        S.annotateKey({ description: "CPUs available to all agents" }),
        S.OptionFromOptionalKey,
        S.withConstructorDefault(Effect.succeedNone)
      ),
      run_cpus: Count.pipe(
        S.annotateKey({ description: "CPUs budgeted per run" }),
        S.OptionFromOptionalKey,
        S.withConstructorDefault(Effect.succeedNone)
      ),
      turbo_concurrency: Count.pipe(S.annotateKey({ description: "How many tasks turbo starts at once" })),
      vitest_max_workers: Count.pipe(S.annotateKey({ description: "How many workers each vitest run starts" }))
    }).pipe(S.annotateKey({ description: "The widths of one check run on this host" }))
  }).pipe($I.annotate("HostBudgetFile", { description: "The host's budget file, fleet-host-budget/v1" }))
) {
  /** How many runs fit in the agent pool. Older budgets only set widths. */
  static readonly slots = ({ budget }: HostBudgetFile): O.Option<number> =>
    O.flatMap(budget.agent_pool_cpus, (pool) => O.map(budget.run_cpus, (run) => Math.max(1, Math.floor(pool / run))))

  static readonly FromJson = S.fromJsonString(HostBudgetFile).pipe(
    withStatics((codec) => ({
      decodeOption: S.decodeOption(codec)
    }))
  )
}

export declare namespace HostBudgetFile {
  /**
   * `HostBudgetFile` as it is written.
   *
   * @see {@link HostBudgetFile} for the schema that checks the `schema` and `budget` fields
   * @category models
   */
  export interface Encoded {
    readonly schema: "fleet-host-budget/v1"
    readonly budget: {
      readonly agent_pool_cpus?: number
      readonly run_cpus?: number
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
 * Each already decoded: the two variables when set to a width, the two ceilings, the budget file when it is there and
 * valid and where it was looked for, the CPUs and memory this process may use, the memory floor the caller names, and whether the run is on CI or a step
 * of a push.
 *
 * @see {@link HostReadings.Encoded} for fields such as `turboVariable` and `vitestVariable`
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
    ),
    turboCeiling: CeilingText.pipe(
      S.annotateKey({ description: "BEEP_TURBO_CEILING: the most tasks the caller lets turbo start" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    vitestCeiling: CeilingText.pipe(
      S.annotateKey({ description: "BEEP_VITEST_CEILING: the most workers the caller lets each vitest run start" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    budgetPath: S.String.pipe(
      S.annotateKey({
        description: "Where the budget file was looked for: BEEP_HOST_BUDGET, else $HOME/.config/beep/host-budget.json"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    memoryFloor: MemoryFloorText.pipe(
      S.annotateKey({ description: "BEEP_MEMORY_FLOOR_GIB: the memory floor in GiB the caller names; 0 turns it off" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    ci: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the run is on CI (CI=true), which the workstation's floor does not hold" }),
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    ),
    pushStep: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Whether the run is a step of a push (BEEP_HOST_RUN set): it sees CI=true, and the workstation's floor still holds it"
      }),
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    )
  }).pipe($I.annotate("HostReadings", { description: "What the host says about a check run's widths" }))
) {}

export declare namespace HostReadings {
  /**
   * `HostReadings` as it is written.
   *
   * @see {@link HostReadings} for the schema that checks fields such as `turboVariable` and `vitestVariable`
   * @category models
   */
  export interface Encoded {
    readonly turboVariable?: string
    readonly vitestVariable?: string
    readonly file?: HostBudgetFile.Encoded
    readonly cpus: number
    readonly memoryBytes: number
    readonly turboCeiling?: string
    readonly vitestCeiling?: string
    readonly budgetPath?: string
    readonly memoryFloor?: string
    readonly ci?: boolean
    readonly pushStep?: boolean
  }
}

/**
 * The widths a caller names as maxima
 *
 * **Details**
 *
 * Turbo's always, vitest's when its tasks start tests. The pre-push hook gives each of its steps these in place of an
 * exact `--concurrency` and `VITEST_MAX_WORKERS`.
 *
 * @see {@link Ceilings.Encoded} for the `turbo` and `vitest` fields
 * @category models
 */
export class Ceilings extends S.Opaque<Ceilings, { readonly brand: unique symbol }>()(
  S.Struct({
    turbo: Count.pipe(S.annotateKey({ description: "The most tasks turbo may start at once" })),
    vitest: Count.pipe(
      S.annotateKey({ description: "The most workers each vitest run may start, when the caller bounds it" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("Ceilings", { description: "The widths a caller names as maxima" }))
) {}

export declare namespace Ceilings {
  /**
   * `Ceilings` as it is written.
   *
   * @see {@link Ceilings} for the schema that checks the `turbo` and `vitest` fields
   * @category models
   */
  export interface Encoded {
    readonly turbo: number
    readonly vitest?: number
  }
}

/**
 * A check run among the host's
 *
 * **Details**
 *
 * How many runs there are, this one too, and the file that counts it, its own or the push's that started it.
 *
 * @see {@link HostRun.Encoded} for the `runs` and `file` fields
 * @category models
 */
export class HostRun extends S.Opaque<HostRun, { readonly brand: unique symbol }>()(
  S.Struct({
    admitted: S.Boolean.pipe(
      S.annotateKey({ description: "Whether this run holds a host slot" }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    runs: Count.pipe(S.annotateKey({ description: "The check runs on the host, this one too" })),
    file: S.String.pipe(
      S.annotateKey({
        description: "The run file that counts it: its own, or the push's that started it; none when it is not counted"
      }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("HostRun", { description: "A check run among the host's" }))
) {
  /** Count only earlier registrations, breaking equal timestamps by file name. */
  static readonly ahead = ({
    live,
    own
  }: {
    readonly live: ReadonlyArray<HostRun.Registration>
    readonly own: HostRun.Registration
  }): number =>
    A.filter(live, (entry) => entry.born < own.born || (entry.born === own.born && entry.name < own.name)).length
}

export declare namespace HostRun {
  /**
   * A live file and its birth time in milliseconds, falling back to its modification time.
   *
   * @category models
   */
  export interface Registration {
    readonly name: string
    readonly born: number
  }

  /**
   * `HostRun` as it is written.
   *
   * @see {@link HostRun} for the schema that checks the `runs` and `file` fields
   * @category models
   */
  export interface Encoded {
    readonly admitted: boolean
    readonly runs: number
    readonly file?: string
  }
}

/**
 * What a check run's file says of the run
 *
 * **Details**
 *
 * The run files of a host are shared by every tool that counts its runs there, and this is the record they share. A run
 * of this repository adds to it the most memory it expects to hold when it registers, and that it has started when it
 * does. Another run then knows what is still to be taken from the memory it reads as available, so two runs that do not
 * fit together never both start on the same free memory. Another tool passes over the two added keys, as this one
 * passes over the keys it does not name.
 *
 * **Gotchas**
 *
 * A run file is empty for a moment while it is being written, and stays empty for a run on a host without slots.
 *
 * @see {@link RunClaim.Encoded} for fields such as `slot`, `peakKib` and `started`
 * @category models
 */
export class RunClaim extends S.Opaque<RunClaim, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: the record's name as beep-effect writes and reads it on the same host
    schema: S.tag("beep-host-run/v1").pipe(S.annotateKey({ description: "The name and version of the shared record" })),
    light: S.Boolean.pipe(S.annotateKey({ description: "Whether the run is too small to count against the host" })),
    slot: S.Struct({
      holder: S.String.pipe(S.annotateKey({ description: "The run file that holds the slot, its own or another's" }))
    }).pipe(
      S.annotateKey({
        description: "The slot another tool's run was given; none while it waits, and for a run of ours"
      }),
      S.OptionFromOptionalKey
    ),
    peakKib: Count.pipe(
      S.annotateKey({ description: "The most private memory the run expects to hold, in KiB" }),
      S.OptionFromOptionalKey
    ),
    started: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether the run has started, or still waits its turn; none when its tool says neither"
      }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("RunClaim", { description: "What a check run's file says of the run" }))
) {
  static readonly FromJson = S.fromJsonString(RunClaim).pipe(
    withStatics((codec) => ({
      decodeOption: S.decodeOption(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )

  /** The record a run of this repository writes. */
  static readonly own = (input: { readonly peakKib: number; readonly started: boolean }): RunClaim =>
    RunClaim.make({
      light: false,
      slot: O.none(),
      peakKib: O.some(input.peakKib),
      started: O.some(input.started)
    })

  /**
   * The text of the file of a run of this repository, as long for one that waits as for one that has started: the
   * second is written over the first in place, so no reader finds a part of it.
   */
  static readonly textOf = Effect.fnUntraced(
    function* (input: {
      readonly peakKib: number
      readonly started: boolean
    }): Effect.fn.Return<string, S.SchemaError> {
      const { peakKib, started } = input
      const waiting = yield* RunClaim.FromJson.encodeEffect(RunClaim.own({ peakKib, started: false }))
      const text = yield* RunClaim.FromJson.encodeEffect(RunClaim.own({ peakKib, started }))
      return Str.padEnd(Str.length(waiting))(text)
    },
    Effect.catchTag("SchemaError", () =>
      Effect.die(Unencodable.make({ message: "the record of this run among the host's did not encode" }))
    )
  )

  /**
   * What another live run's file says of it: whether it has started, and the most it expects to hold; none for a run
   * that takes no memory of its own.
   *
   * **Details**
   *
   * A light run takes next to nothing, and a run whose slot another live run holds is a part of that run, whose
   * processes already count its memory. A run that does not say whether it started has when it was given a slot or is
   * among the oldest that may hold one. An empty file is still being written while it is `fresh`, and a run with a file
   * that says nothing known is taken as one that no record measured.
   */
  static readonly seen = (input: {
    readonly name: string
    readonly text: O.Option<string>
    readonly live: ReadonlyArray<string>
    readonly inSlots: boolean
    readonly fresh: boolean
  }): O.Option<Pick<RunClaim.Holding, "started" | "peakKib">> => {
    const { name, text, live, inSlots, fresh } = input
    const claim = O.flatMap(text, RunClaim.FromJson.decodeOption)
    if (O.isNone(claim)) {
      const writing = fresh && O.exists(text, Str.isEmpty)
      return O.some({ started: inSlots && !writing, peakKib: O.none() })
    }
    const { light, slot, peakKib, started } = claim.value
    const inAnother = O.exists(slot, ({ holder }) => holder !== name && A.contains(live, holder))
    if (light || inAnother) return O.none()
    return O.some({ started: O.getOrElse(started, () => O.isSome(slot) || inSlots), peakKib })
  }

  /** What a started run will still take: the most it expects to hold, less what it holds. */
  static readonly stillToTake = (run: Pick<RunClaim.Holding, "peakKib" | "heldKib">): number =>
    Math.max(0, O.getOrElse(run.peakKib, () => unmeasuredPeakKib) - run.heldKib)

  /**
   * Why a run that expects to hold `peakKib` may not start beside `others` yet, as a sentence; none when it may.
   *
   * **Details**
   *
   * Runs start in the order they registered, so a run waits behind an earlier one that has not started. The first in
   * line starts when what it expects fits in the available memory less what the started runs will still take, with the
   * budget's `spare` left. With no other run started it starts at once: no check could give memory back, and the
   * floor still holds it.
   */
  static readonly waitsFor = (input: {
    readonly peakKib: number
    readonly availableKib: number
    readonly others: ReadonlyArray<RunClaim.Holding>
  }): O.Option<string> => {
    const { peakKib, availableKib, others } = input
    const before = A.filter(others, (run) => run.earlier && !run.started).length
    if (before > 0) return O.some(`${before} earlier ${before === 1 ? "run waits" : "runs wait"} for memory first.`)
    const started = A.filter(others, (run) => run.started)
    if (A.isReadonlyArrayEmpty(started)) return O.none()
    const room = availableKib - A.reduce(started, 0, (sum, run) => sum + RunClaim.stillToTake(run))
    if (room >= peakKib + memoryBudget.spare.gib * kibPerGib) return O.none()
    const rest = started.length === 1 ? "1 other run" : `${started.length} other runs`
    return O.some(
      `This run expects up to ${gibText(peakKib)} and leaves ${memoryBudget.spare.gib} GiB spare; ${gibText(Math.max(0, room))} is free after what ${rest} will still take.`
    )
  }
}

export declare namespace RunClaim {
  /**
   * Another live run as a run in line sees it: whether it registered earlier, whether it has started, what it expects
   * to hold and what it holds.
   *
   * @category models
   */
  export interface Holding {
    readonly earlier: boolean
    readonly started: boolean
    readonly peakKib: O.Option<number>
    readonly heldKib: number
  }

  /**
   * `RunClaim` as it is written.
   *
   * @see {@link RunClaim} for the schema that checks fields such as `slot`, `peakKib` and `started`
   * @category models
   */
  export interface Encoded {
    readonly schema: "beep-host-run/v1"
    readonly light: boolean
    readonly slot?: { readonly holder: string }
    readonly peakKib?: number
    readonly started?: boolean
  }
}

/**
 * A run counted by nobody: the only one, with no run file.
 *
 * @category constants
 */
export const uncountedRun: HostRun = HostRun.make({ runs: 1, file: O.none() })

/**
 * The two widths of one check run
 *
 * **Details**
 *
 * The tasks turbo starts at once, and the workers each vitest run starts.
 *
 * @see {@link CheckWidths.Encoded} for the `turbo` and `vitest` fields
 * @category models
 */
export class CheckWidths extends S.Opaque<CheckWidths, { readonly brand: unique symbol }>()(
  S.Struct({
    turbo: Width.pipe(S.annotateKey({ description: "How many tasks turbo starts at once" })),
    vitest: Width.pipe(S.annotateKey({ description: "How many workers each vitest run starts" }))
  }).pipe($I.annotate("CheckWidths", { description: "The two widths of one check run" }))
) {}

export declare namespace CheckWidths {
  /**
   * `CheckWidths` as it is written.
   *
   * @see {@link CheckWidths} for the schema that checks the `turbo` and `vitest` fields
   * @category models
   */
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
 * The widths derived from the host, the fleet's own derivation, which writes the host's budget file.
 *
 * **Details**
 *
 * A reserve of 15% of the CPUs (at least one) is left to the host, a run uses at most the rest, about 1.5 GiB a worker
 * past 4 GiB, and 16 CPUs; turbo starts about the square root of that, and each vitest run shares the rest. A 12-CPU
 * host with 48 GiB gives 3 tasks and 3 workers.
 *
 * **Example** (Sizing workers from CPU and memory limits)
 *
 * ```ts
 * import { derivedWidths } from "./HostBudget.schema.ts"
 *
 * derivedWidths({ cpus: 12, memoryBytes: 48 * 1024 ** 3 }) // => { turbo: 3, vitest: 3 }
 * ```
 *
 * @category getters
 */
export const derivedWidths = (host: { readonly cpus: number; readonly memoryBytes: number }) => {
  const reserve = Math.max(1, Math.ceil(0.15 * host.cpus))
  const pool = Math.max(1, host.cpus - reserve)
  const byMemory = Math.max(2, Math.floor((host.memoryBytes / gib - memoryBaseGib) / memoryPerWorkerGib))
  const run = Math.min(pool, byMemory, runCeiling)
  const turbo = Math.max(2, Math.floor(Math.sqrt(run) + 0.5))
  return { turbo, vitest: Math.max(1, Math.floor(run / turbo)) }
}

/**
 * The caller's own `--concurrency`, as `--concurrency=<n>` or `--concurrency <n>`; the last one, as turbo takes it.
 *
 * **Details**
 *
 * Only the words before turbo's own `--` are read: the words after it are its tasks', and a `--concurrency` there is
 * a task's.
 *
 * @category getters
 */
export const callerConcurrency = (args: ReadonlyArray<string>): O.Option<string> => {
  const own = A.takeWhile(args, (arg) => arg !== "--")
  return A.findLast(own, (arg, index): O.Option<string> =>
    Str.startsWith("--concurrency=")(arg)
      ? O.some(Str.slice("--concurrency=".length)(arg))
      : arg === "--concurrency"
        ? A.get(own, index + 1)
        : O.none()
  )
}

/**
 * The two widths of a check run whose turbo words are `args`, from what the host says, each by the precedence above:
 * the caller's `--concurrency`, then the environment, then the host's budget file, then the host itself.
 *
 * @category getters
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
  O.flatMap(WorkerCountText.decodeOption(Width.widthText(width)), S.decodeOption(S.NumberFromString.check(S.isInt())))

/**
 * The widths of a run that starts beside others: its part of the CPUs one run alone would use.
 *
 * **Details**
 *
 * `runs` check runs are on the host, this one too, and each takes its part of turbo's width times vitest's. A run
 * whose turbo runs go side by side (`lanes`, 1 when absent) splits its part between them, so `check laws` alone, with
 * its two turbo runs, is as wide as two runs. Turbo starts about the square root of the part (at least two tasks, so a
 * check and a lint still go side by side) and each vitest run shares the rest; neither width is ever raised. A run
 * alone in one lane, a run whose caller named turbo's width, and a width that is a percentage are taken as they are.
 * Three by three beside one other run gives two by two; beside three others, two by one; alone in two lanes, two by
 * two, as two runs.
 *
 * @category combinators
 */
export const sharedWidths = (input: {
  readonly widths: CheckWidths
  readonly runs: number
  readonly lanes?: number
}): CheckWidths => {
  const { widths, runs } = input
  const lanes = Math.max(1, input.lanes ?? 1)
  if (runs * lanes <= 1 || Width.guards.Caller(widths.turbo)) return widths
  return widthCount(widths.turbo).pipe(
    O.zipWith(widthCount(widths.vitest), (turbo, vitest) => {
      const part = Math.max(1, Math.floor((turbo * vitest) / (runs * lanes)))
      const turboShare = Math.max(2, Math.floor(Math.sqrt(part) + 0.5))
      const sharedTurbo = Math.min(turbo, turboShare)
      const vitestShare = Math.max(1, Math.floor(part / sharedTurbo))
      const sharedVitest = Math.min(vitest, vitestShare)
      return CheckWidths.make({
        turbo: sharedTurbo < turbo ? Width.cases.Shared.make({ count: sharedTurbo, runs, lanes }) : widths.turbo,
        vitest: sharedVitest < vitest ? Width.cases.Shared.make({ count: sharedVitest, runs, lanes }) : widths.vitest
      })
    }),
    O.getOrElse(() => widths)
  )
}

/** A width as a count on a host of `cpus` CPUs: a percentage is that share of them, at least one. */
const countOn = (input: { readonly width: Width; readonly cpus: number }): O.Option<number> => {
  const text = Width.widthText(input.width)
  return O.orElse(widthCount(input.width), () =>
    O.map(percentageOf(text), (percent) => Math.max(1, Math.trunc((input.cpus * percent) / 100)))
  )
}

/** A width capped by the ceiling a variable named: the ceiling when it is lower, the width as it is otherwise. */
const capped = (input: {
  readonly width: Width
  readonly ceiling: O.Option<string>
  readonly variable: string
  readonly cpus: number
}): Width =>
  input.ceiling.pipe(
    O.flatMap((text) => S.decodeOption(S.NumberFromString.check(S.isInt()))(text)),
    O.zipWith(countOn({ width: input.width, cpus: input.cpus }), (ceiling, count) => ({ ceiling, count })),
    O.match({
      onNone: () => input.width,
      onSome: ({ ceiling, count }) =>
        ceiling < count ? Width.cases.Ceiling.make({ variable: input.variable, count: ceiling }) : input.width
    })
  )

/**
 * Each width capped by the ceiling the caller named for it (`BEEP_TURBO_CEILING`, `BEEP_VITEST_CEILING`).
 *
 * **Details**
 *
 * A lower ceiling becomes the width, a higher one changes nothing, so a ceiling only lowers: four by four under
 * ceilings of 10 and 1 is four by one. A run whose caller named turbo's width is taken as it is, whatever the ceilings
 * say: CI names both widths. A percentage is compared as its share of the host's CPUs.
 *
 * @category combinators
 */
export const ceilingWidths = (input: { readonly widths: CheckWidths; readonly host: HostReadings }): CheckWidths => {
  const { widths, host } = input
  if (Width.guards.Caller(widths.turbo)) return widths
  return CheckWidths.make({
    turbo: capped({
      width: widths.turbo,
      ceiling: host.turboCeiling,
      variable: hostVariables.turboCeiling,
      cpus: host.cpus
    }),
    vitest: capped({
      width: widths.vitest,
      ceiling: host.vitestCeiling,
      variable: hostVariables.vitestCeiling,
      cpus: host.cpus
    })
  })
}

/** KiB in a GiB: `/proc/meminfo` writes KiB. */
const kibPerGib = 1024 ** 2

/**
 * What a run that no record measured is taken to hold at most, in KiB: the budget's `unmeasured`.
 *
 * @category constants
 */
export const unmeasuredPeakKib = memoryBudget.unmeasured.gib * kibPerGib

/** GiB as a sentence says them: 24.0 GiB. */
const gibText = (kib: number): string => `${(kib / kibPerGib).toFixed(1)} GiB`

/**
 * The memory floor a check run waits above: `BEEP_MEMORY_FLOOR_GIB` when it is set (`0` turns it off), else none on
 * CI, else the workstation's (`memoryBudget.floor`).
 *
 * **Details**
 *
 * A push's step runs with `CI=true` and only the variables the push gives it, so it is told apart by the push's run
 * (`BEEP_HOST_RUN`): the workstation's floor holds it, with CI's limit on the wait. A floor its caller named does not
 * reach it.
 *
 * No floor holds a run whose host's memory could not be read, nor one whose floor is at or above all the host's
 * memory, which no wait could meet: a 16 GiB runner with the workstation's 24 GiB would otherwise wait forever.
 *
 * @category getters
 */
export const memoryFloorOf = (input: {
  readonly host: HostReadings
  readonly memory: O.Option<HostMemory>
}): MemoryFloor => {
  if (O.isNone(input.memory))
    return MemoryFloor.cases.Off.make({ reason: "the host's memory could not be read from /proc/meminfo" })
  const memory = input.memory.value
  const named = O.flatMap(input.host.memoryFloor, S.decodeOption(S.FiniteFromString))
  const floor = O.match(named, {
    onSome: (gib) =>
      gib === 0
        ? MemoryFloor.cases.Off.make({ reason: `${hostVariables.memoryFloor}=0 turns it off` })
        : MemoryFloor.cases.Environment.make({ gib }),
    onNone: () =>
      input.host.ci && !input.host.pushStep
        ? MemoryFloor.cases.Off.make({
            reason: `on CI, which the workstation's floor does not hold; ${hostVariables.memoryFloor} names one there`
          })
        : MemoryFloor.cases.Budget.make({ gib: memoryBudget.floor.gib })
  })
  return O.match(MemoryFloor.floorGibOf(floor), {
    onNone: () => floor,
    onSome: (gib) =>
      gib * kibPerGib >= memory.totalKib
        ? MemoryFloor.cases.Off.make({
            reason: `the floor of ${gib} GiB is at or above all of this host's ${gibText(memory.totalKib)}, which no wait could meet`
          })
        : floor
  })
}

/**
 * Whether a run must wait: a floor holds it and the host's available memory is under it.
 *
 * @category predicates
 */
export const memoryShort = (input: {
  readonly memory: Pick<HostMemory, "availableKib">
  readonly floor: MemoryFloor
}): boolean => O.exists(MemoryFloor.floorGibOf(input.floor), (gib) => input.memory.availableKib < gib * kibPerGib)

/**
 * How many tasks at once the memory above the floor carries, at what one task was measured to hold; at least one.
 * None when no floor holds the run.
 *
 * @category getters
 */
export const tasksCarried = (input: {
  readonly memory: Pick<HostMemory, "availableKib">
  readonly floor: MemoryFloor
  readonly perTask?: Pick<MemoryFigure, "gib">
}): O.Option<number> => {
  const perTask = input.perTask ?? memoryBudget.perTask
  return O.map(MemoryFloor.floorGibOf(input.floor), (gib) =>
    Math.max(1, Math.floor((input.memory.availableKib - gib * kibPerGib) / (perTask.gib * kibPerGib)))
  )
}

/**
 * Turbo's width capped by the tasks the memory above the floor carries (`tasksCarried`).
 *
 * **Details**
 *
 * Only lowers, as a ceiling does: 61 GiB available over a floor of 24 at 3 GiB a task carries 12 tasks, which leaves a
 * width of 3 as it is, and 30 GiB carries 2. A run whose turbo runs go side by side (`lanes`, 1 when absent) splits
 * what the memory carries between them, at least one task each. A run no floor holds, and one whose caller named
 * turbo's width (CI), are taken as they are. Vitest's width is not touched: a task's figure already holds its workers.
 *
 * @category combinators
 */
export const memoryWidths = (input: {
  readonly widths: CheckWidths
  readonly memory: Pick<HostMemory, "availableKib">
  readonly floor: MemoryFloor
  readonly cpus: number
  readonly lanes?: number
  readonly perTask?: Pick<MemoryFigure, "gib">
}): CheckWidths => {
  const { widths } = input
  if (Width.guards.Caller(widths.turbo)) return widths
  const perTask = input.perTask ?? memoryBudget.perTask
  const lanes = Math.max(1, input.lanes ?? 1)
  return tasksCarried({ memory: input.memory, floor: input.floor, perTask }).pipe(
    O.map((tasks) => Math.max(1, Math.floor(tasks / lanes))),
    O.zipWith(countOn({ width: widths.turbo, cpus: input.cpus }), (carried, count) =>
      carried < count
        ? CheckWidths.make({
            turbo: Width.cases.Memory.make({ count: carried, perTaskGib: perTask.gib }),
            vitest: widths.vitest
          })
        : widths
    ),
    O.getOrElse(() => widths)
  )
}

/**
 * The host's memory as a run reads it, and the floor that holds the run
 *
 * **Details**
 *
 * What the runner read when the run started, after any wait, for the last stage of `runWidths`.
 *
 * @see {@link MemoryAtStart.Encoded} for the `memory` and `floor` fields
 * @category models
 */
export class MemoryAtStart extends S.Opaque<MemoryAtStart, { readonly brand: unique symbol }>()(
  S.Struct({
    memory: HostMemory.pipe(S.annotateKey({ description: "The host's memory when the run started" })),
    floor: MemoryFloor.pipe(S.annotateKey({ description: "The floor that held the run, or why none did" }))
  }).pipe(
    $I.annotate("MemoryAtStart", {
      description: "The host's memory as a run reads it, and the floor that holds the run"
    })
  )
) {}

export declare namespace MemoryAtStart {
  /**
   * `MemoryAtStart` as it is written.
   *
   * @see {@link MemoryAtStart} for the schema that checks the `memory` and `floor` fields
   * @category models
   */
  export interface Encoded {
    readonly memory: HostMemory.Encoded
    readonly floor: MemoryFloor.Encoded
  }
}

/**
 * The widths the check runner gives a turbo run, in one pipeline.
 *
 * **Details**
 *
 * The widths of a run alone (`checkWidths`), then its part of the host beside the other runs and between its own lanes
 * (`sharedWidths`), then the caller's ceilings (`ceilingWidths`), then the memory above the floor (`memoryWidths`),
 * when the host's memory was read. The sharing comes before the ceiling, so a run gets the lower of its ceiling and
 * its part: a ceiling divided too would cut a run that asks for little a second time. On a four by four budget under
 * ceilings of 10 and 1, a run alone in two lanes gets three by one. A stage that derives from the final widths (a
 * thread count from the final vitest count, say) goes after the memory, here.
 *
 * @category getters
 */
export const runWidths = (input: {
  readonly args: ReadonlyArray<string>
  readonly host: HostReadings
  readonly run: HostRun
  readonly lanes: number
  readonly memory?: MemoryAtStart
}): CheckWidths => {
  const capped = ceilingWidths({
    widths: sharedWidths({
      widths: checkWidths({ args: input.args, host: input.host }),
      runs: input.run.admitted ? 1 : input.run.runs,
      lanes: input.lanes
    }),
    host: input.host
  })
  return input.memory === undefined
    ? capped
    : memoryWidths({
        widths: capped,
        memory: input.memory.memory,
        floor: input.memory.floor,
        cpus: input.host.cpus,
        lanes: input.lanes
      })
}

/**
 * The law partition caps Turbo after host budgeting, even for explicit caller widths.
 * Vitest keeps the host decision. A host slot changes sharing only, never this limit.
 *
 * @category combinators
 */
export const limitByPartition = (input: {
  readonly widths: CheckWidths
  readonly limit: O.Option<number>
  readonly cpus: number
}): CheckWidths =>
  O.match(input.limit, {
    onNone: () => input.widths,
    onSome: (count) =>
      CheckWidths.make({
        turbo: capped({
          width: input.widths.turbo,
          ceiling: O.some(String(count)),
          variable: "law partition",
          cpus: input.cpus
        }),
        vitest: input.widths.vitest
      })
  })

/** The reading in words: available memory and free swap. */
const readingWords = (memory: HostMemory): string =>
  `${gibText(memory.availableKib)} available and ${gibText(memory.swapFreeKib)} of swap free`

/** What a task holds, in words, with what the figure rests on. */
const perTaskWords = `a task of a check holds about ${memoryBudget.perTask.gib} GiB (${memoryBudget.perTask.source})`

/**
 * The one line a run prints when it starts to wait for memory: the reading, the floor, what a task holds, and how
 * long it may wait.
 *
 * @category formatting
 */
export const memoryWaitingSentence = (input: {
  readonly memory: HostMemory
  readonly floor: MemoryFloor
  readonly limit: O.Option<Duration.Duration>
}): string => {
  const until = O.match(input.limit, {
    onNone: () => "It starts when available memory is back at the floor.",
    onSome: (limit) =>
      `It starts when available memory is back at the floor, or after ${Duration.format(limit)}, since on CI a run never waits longer.`
  })
  return `Waiting for memory: ${readingWords(input.memory)}, under ${MemoryFloor.floorWords(input.floor)}; ${perTaskWords}. ${until}`
}

/**
 * The one line a run prints when it starts: at once, after a wait, or after the longest wait CI allows; with the
 * reading, the floor, and the tasks the memory above it carries.
 *
 * @category formatting
 */
export const memoryStartSentence = (input: {
  readonly memory: HostMemory
  readonly floor: MemoryFloor
  readonly waited: Duration.Duration
  readonly gaveUp: boolean
}): string => {
  const carried = O.match(tasksCarried({ memory: input.memory, floor: input.floor }), {
    onNone: () => "",
    onSome: (tasks) =>
      `; the memory above the floor carries ${tasks} ${tasks === 1 ? "task" : "tasks"} at once, as ${perTaskWords}`
  })
  const head = input.gaveUp
    ? `Memory still under the floor after ${Duration.format(input.waited)}, the longest a run on CI waits, so it starts`
    : Duration.isZero(input.waited)
      ? "Memory: started at once"
      : `Memory returned after ${Duration.format(input.waited)}, so it starts`
  return `${head}: ${readingWords(input.memory)}, ${input.gaveUp || !Duration.isZero(input.waited) ? "against" : "at or above"} ${MemoryFloor.floorWords(input.floor)}${carried}.`
}

/**
 * The words turbo is given for its width: none when the caller gave its own, which turbo already reads.
 *
 * @category converting
 */
export const turboWidthArgs = (widths: CheckWidths): ReadonlyArray<string> =>
  Width.guards.Caller(widths.turbo) ? [] : [`--concurrency=${Width.widthText(widths.turbo)}`]

/**
 * The variables every task of the run is given: `VITEST_MAX_WORKERS`, unless it already came from the environment,
 * which the task inherits as it is.
 *
 * **Details**
 *
 * Turbo lets it through without hashing it (`passThroughEnv` in `turbo.json`).
 *
 * @category converting
 */
export const vitestWidthEnv = (widths: CheckWidths): R.ReadonlyRecord<string, string> =>
  Width.guards.Environment(widths.vitest)
    ? R.empty<string, string>()
    : { VITEST_MAX_WORKERS: Width.widthText(widths.vitest) }

/**
 * The variables a step's ceilings are handed on by: `BEEP_TURBO_CEILING`, and `BEEP_VITEST_CEILING` when it has one.
 *
 * @category converting
 */
export const ceilingsEnv = (ceilings: Ceilings): R.ReadonlyRecord<string, string> => ({
  [hostVariables.turboCeiling]: `${ceilings.turbo}`,
  ...O.match(ceilings.vitest, {
    onNone: () => ({}),
    onSome: (vitest) => R.singleton(hostVariables.vitestCeiling, `${vitest}`)
  })
})

/**
 * The ceilings in words: "at most 10 tasks at once and 1 test worker", "at most 2 tasks at once".
 *
 * @category formatting
 */
export const ceilingsWords = (ceilings: Ceilings): string =>
  O.match(ceilings.vitest, {
    onNone: () => `at most ${ceilings.turbo} tasks at once`,
    onSome: (vitest) =>
      `at most ${ceilings.turbo} tasks at once and ${vitest} test ${vitest === 1 ? "worker" : "workers"}`
  })

/**
 * What a push hands its steps, which run with a home of their own: the budget file it read (`BEEP_HOST_BUDGET`), and
 * the run file that counts the push (`BEEP_HOST_RUN`). Only a holder repeats its path in `BEEP_HOST_SLOT`,
 * so a step inherits full widths even on CI and a push that timed out still shares them.
 *
 * @category converting
 */
export const hostRunEnv = (input: {
  readonly readings: HostReadings
  readonly run: HostRun
}): R.ReadonlyRecord<string, string> => ({
  ...O.match(input.readings.budgetPath, {
    onNone: () => ({}),
    onSome: (path) => R.singleton(hostVariables.budget, path)
  }),
  ...O.match(input.run.file, {
    onNone: () => ({}),
    onSome: (file) => ({
      [hostVariables.run]: file,
      ...(input.run.admitted ? R.singleton(hostVariables.slot, file) : {})
    })
  })
})

/**
 * A push among the host's check runs, as its steps are told it
 *
 * **Details**
 *
 * The run that counts it for its whole life, and the variables (`hostRunEnv`) that name that run's file and the budget
 * file to a step running with a home of its own.
 *
 * @see {@link PushHost.Encoded} for the `run` and `env` fields
 * @category models
 */
export class PushHost extends S.Opaque<PushHost, { readonly brand: unique symbol }>()(
  S.Struct({
    run: HostRun.pipe(S.annotateKey({ description: "The run that counts the push, its steps too" })),
    env: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "The budget, run and admitted slot paths for every step" })
    )
  }).pipe($I.annotate("PushHost", { description: "A push among the host's check runs, as its steps are told it" }))
) {}

export declare namespace PushHost {
  /**
   * `PushHost` as it is written.
   *
   * @see {@link PushHost} for the schema that checks the `run` and `env` fields
   * @category models
   */
  export interface Encoded {
    readonly run: HostRun.Encoded
    readonly env: { readonly [variable: string]: string }
  }
}

/**
 * One sentence saying how wide the run goes, where each width came from, and where the run is counted.
 *
 * @category formatting
 */
export const widthsSentence = (input: { readonly widths: CheckWidths; readonly run: HostRun }): string => {
  const { widths, run } = input
  const counted = O.match(run.file, {
    onNone: () => "Not counted among the host's check runs: its run file could not be written.",
    onSome: (file) => `Counted as ${file}.`
  })
  return `Check width: turbo runs ${Width.widthText(widths.turbo)} tasks at once (${Width.widthSource(widths.turbo)}), each vitest run ${Width.widthText(widths.vitest)} workers (${Width.widthSource(widths.vitest)}). ${counted}`
}
