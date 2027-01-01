/**
 * What a check run leaves behind on its host: two lines of `~/.cache/beep/check-records/<host>.ndjson`, `Started` when
 * it begins and `Ended` when it ends, saying what ran, where, how wide, beside how many other runs, the CPU its process
 * tree used, the most memory the tree held at once, the host at its worst, turbo's counts, the paths its change
 * covered and how it ended. A run killed with `-9` leaves `Started` alone, and history says so.
 *
 * **Details**
 *
 * The one thing not to break: a line written today still decodes after later steps change the widths' schema. A
 * record therefore holds its own small shape of a width (`RecordWidth`), made from a `Width` by `recordWidthOf`, never
 * `Width` itself, and every line keeps `v: 1`. A key a later step adds to a line is passed over by today's reader.
 *
 * Memory is bytes (`ByteSize`), times are `DateTime` and durations `Duration`, each decoded from the number the line
 * holds. Where `/proc` cannot be read a record says "not measured" with the reason; it never writes a zero.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { withJsonText } from "@beep/schema/Wire"

import { PositiveIntegerText } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { byteSizeText, cpuSecondsText } from "../../internal/reportFormatting.ts"
import { CheckTier, RootRun } from "./CheckTier.schema.ts"
import { Width, unmeasuredPeakKib } from "./HostBudget.schema.ts"

/** A count of zero or more. */
const Count0 = S.Int.check(S.isGreaterThanOrEqualTo(0))

/** A count of at least one. */
const Count = S.Int.check(S.isGreaterThanOrEqualTo(1))

/** A size in bytes a line holds as a number: at most 2^53 - 1 bytes, so it is written back as it was read. */
const Bytes = S.ByteSizeFromNumber.check(
  S.makeFilter((size: ByteSize.ByteSize) => O.isSome(ByteSize.toNumber(size)), {
    expected: "a size of at most 2^53 - 1 bytes"
  })
)

/**
 * The id a run's two lines share
 *
 * **Details**
 *
 * The id a run's two lines share: its start in base-36 epoch milliseconds, a dash, and a base-36 random number.
 *
 * @see {@link RecordId.Encoded} for the record id supplied as a string
 * @category models
 */
export const RecordId = S.String.check(
  S.isPattern(/^[0-9a-z]+-[0-9a-z]+$/, { expected: "a record id: base-36 millis, a dash, base-36 random" })
).pipe(S.brand("RecordId"), $I.annotate("RecordId", { description: "The id a run's two lines share" }))

export type RecordId = typeof RecordId.Type

export declare namespace RecordId {
  /**
   * `RecordId` as it is written.
   *
   * @see {@link RecordId} for the schema that checks the record id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A label a person gives runs
 *
 * **Details**
 *
 * A label a person gives runs through `BEEP_CHECK_LABEL`, such as `baseline-2026-12-05`: lower-case letters, digits
 * and dashes, at most 64.
 *
 * @see {@link RunLabel.Encoded} for the run label supplied as a string
 * @category models
 */
export const RunLabel = S.String.check(
  S.isPattern(/^[a-z0-9][a-z0-9-]{0,63}$/, {
    expected: "a label of lower-case letters, digits and dashes, at most 64, such as baseline-2026-12-05"
  })
).pipe(
  $I.annotate("RunLabel", { description: "A label a person gives runs" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeOption: S.decodeOption(schema)
  }))
)

export type RunLabel = typeof RunLabel.Type

export declare namespace RunLabel {
  /**
   * `RunLabel` as it is written.
   *
   * @see {@link RunLabel} for the schema that checks the run label supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Which laws check laws ran
 *
 * **Details**
 *
 * Which laws `check laws` ran.
 *
 * @see {@link LawShard.Encoded} for the input alternatives including `"all"` and `"root"`
 * @category models
 */
// literal-case: typed on the command line (`beep check laws --shard all|root|documentation`)
export const LawShard = LiteralKit(["all", "root", "documentation"]).pipe(
  $I.annotate("LawShard", { description: "Which laws check laws ran" })
)

export type LawShard = typeof LawShard.Type

export declare namespace LawShard {
  /**
   * `LawShard` as it is written.
   *
   * @see {@link LawShard} for the schema that distinguishes the cases including `"all"` and `"root"`
   * @category models
   */
  export type Encoded = "all" | "root" | "documentation"
}

/**
 * git push's hook, or ci preflight run by hand
 *
 * **Details**
 *
 * What started a push's checks: git push's hook, or `ci preflight` run by hand.
 *
 * @see {@link PushVia.Encoded} for the input alternatives `"Hook"` and `"Preflight"`
 * @category models
 */
export const PushVia = LiteralKit(["Hook", "Preflight"]).pipe(
  $I.annotate("PushVia", { description: "git push's hook, or ci preflight run by hand" })
)

export type PushVia = typeof PushVia.Type

export declare namespace PushVia {
  /**
   * `PushVia` as it is written.
   *
   * @see {@link PushVia} for the schema that distinguishes the cases `"Hook"` and `"Preflight"`
   * @category models
   */
  export type Encoded = "Hook" | "Preflight"
}

/**
 * The prospective merge, or untouched main on the draft path
 *
 * **Details**
 *
 * Which checkout a push's step ran in: the prospective merge, or untouched main on the draft path.
 *
 * @see {@link PushCheckout.Encoded} for the input alternatives `"Merge"` and `"Main"`
 * @category models
 */
export const PushCheckout = LiteralKit(["Merge", "Main"]).pipe(
  $I.annotate("PushCheckout", { description: "The prospective merge, or untouched main on the draft path" })
)

export type PushCheckout = typeof PushCheckout.Type

export declare namespace PushCheckout {
  /**
   * `PushCheckout` as it is written.
   *
   * @see {@link PushCheckout} for the schema that distinguishes the cases `"Merge"` and `"Main"`
   * @category models
   */
  export type Encoded = "Merge" | "Main"
}

/**
 * The kind of a recorded run: a case of RunSubject
 *
 * **Details**
 *
 * The kinds of run a record names, each a case of {@link RunSubject}: what `check history --kind` takes.
 *
 * @see {@link RunKind.Encoded} for the input alternatives including `"Tier"` and `"Changed"`
 * @category models
 */
export const RunKind = LiteralKit([
  "Tier",
  "Changed",
  "Laws",
  "Packages",
  "Types",
  "Proofs",
  "Root",
  "Command",
  "Push",
  "PushStep"
]).pipe($I.annotate("RunKind", { description: "The kind of a recorded run: a case of RunSubject" }))

export type RunKind = typeof RunKind.Type

export declare namespace RunKind {
  /**
   * `RunKind` as it is written.
   *
   * @see {@link RunKind} for the schema that distinguishes the cases including `"Tier"` and `"Changed"`
   * @category models
   */
  export type Encoded =
    | "Tier"
    | "Changed"
    | "Laws"
    | "Packages"
    | "Types"
    | "Proofs"
    | "Root"
    | "Command"
    | "Push"
    | "PushStep"
}

/**
 * What a recorded run ran
 *
 * **Details**
 *
 * What a recorded run ran: a tier of the check (`bun run check` is `loop`), `check changed`, `check laws`, `check
 * packages`, `check types`, `check proofs`, one of the root's test, lint and build (`check tests`, `check lint`,
 * `check build`), a command given to `check run`, a whole push, or one step of one.
 *
 * @see {@link RunSubject.Encoded} for the input alternatives including `Tier.Encoded` and `Changed.Encoded`
 * @category models
 */
export const RunSubject = S.TaggedUnion({
  Tier: { tier: CheckTier.pipe(S.annotateKey({ description: "The tier: loop, ci or full" })) },
  Changed: {
    base: S.String.pipe(
      S.annotateKey({ description: "--base as it was given; none: the default" }),
      S.OptionFromOptionalKey
    )
  },
  Laws: { shard: LawShard.pipe(S.annotateKey({ description: "Which laws ran" })) },
  Packages: {},
  Types: {},
  Proofs: { nightly: S.Boolean.pipe(S.annotateKey({ description: "Whether the nightly proofs ran" })) },
  Root: { run: RootRun.pipe(S.annotateKey({ description: "Which of the root's test, lint and build ran" })) },
  Command: {
    words: S.Array(S.String).pipe(S.annotateKey({ description: "check run -- <command>, as it was given" }))
  },
  Push: {
    via: PushVia.pipe(S.annotateKey({ description: "The hook, or ci preflight by hand" })),
    destination: S.String.pipe(S.annotateKey({ description: "The ref pushed to, or the one preflight was named" })),
    head: S.String.pipe(S.annotateKey({ description: "The commit pushed" })),
    base: S.String.pipe(S.annotateKey({ description: "The commit it was checked against" }))
  },
  PushStep: {
    push: RecordId.pipe(S.annotateKey({ description: "The recorded push this step is part of" })),
    step: S.String.pipe(S.annotateKey({ description: "The step's name" })),
    index: Count.pipe(S.annotateKey({ description: "The step's place, from 1" })),
    of: Count.pipe(S.annotateKey({ description: "How many steps the push has" })),
    checkout: PushCheckout.pipe(S.annotateKey({ description: "The checkout the step ran in" }))
  }
} satisfies Record<RunKind, S.Struct.Fields>).pipe(
  $I.annotate("RunSubject", { description: "What a recorded run ran" })
)

export type RunSubject = typeof RunSubject.Type

export declare namespace RunSubject {
  /**
   * The `Tier` case of `RunSubject`.
   *
   * @category models
   */
  export type Tier = Extract<RunSubject, { readonly _tag: "Tier" }>
  /**
   * The written form of the `Tier` case of `RunSubject`.
   *
   * @category models
   */
  export namespace Tier {
    /**
     * The `Tier` case of `RunSubject` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Tier"
      readonly tier: CheckTier.Encoded
    }
  }
  /**
   * The `Changed` case of `RunSubject`.
   *
   * @category models
   */
  export type Changed = Extract<RunSubject, { readonly _tag: "Changed" }>
  /**
   * The written form of the `Changed` case of `RunSubject`.
   *
   * @category models
   */
  export namespace Changed {
    /**
     * The `Changed` case of `RunSubject` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Changed"
      readonly base?: string
    }
  }
  /**
   * The `Laws` case of `RunSubject`.
   *
   * @category models
   */
  export type Laws = Extract<RunSubject, { readonly _tag: "Laws" }>
  /**
   * The written form of the `Laws` case of `RunSubject`.
   *
   * @category models
   */
  export namespace Laws {
    /**
     * The `Laws` case of `RunSubject` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Laws"
      readonly shard: LawShard.Encoded
    }
  }
  /**
   * The `Packages` case of `RunSubject`.
   *
   * @category models
   */
  export type Packages = Extract<RunSubject, { readonly _tag: "Packages" }>
  /**
   * The written form of the `Packages` case of `RunSubject`.
   *
   * @category models
   */
  export namespace Packages {
    /**
     * The `Packages` case of `RunSubject` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Packages"
    }
  }
  /**
   * The `Types` case of `RunSubject`.
   *
   * @category models
   */
  export type Types = Extract<RunSubject, { readonly _tag: "Types" }>
  /**
   * The written form of the `Types` case of `RunSubject`.
   *
   * @category models
   */
  export namespace Types {
    /**
     * The `Types` case of `RunSubject` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Types"
    }
  }
  /**
   * The `Proofs` case of `RunSubject`.
   *
   * @category models
   */
  export type Proofs = Extract<RunSubject, { readonly _tag: "Proofs" }>
  /**
   * The written form of the `Proofs` case of `RunSubject`.
   *
   * @category models
   */
  export namespace Proofs {
    /**
     * The `Proofs` case of `RunSubject` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Proofs"
      readonly nightly: boolean
    }
  }
  /**
   * The `Root` case of `RunSubject`.
   *
   * @category models
   */
  export type Root = Extract<RunSubject, { readonly _tag: "Root" }>
  /**
   * The written form of the `Root` case of `RunSubject`.
   *
   * @category models
   */
  export namespace Root {
    /**
     * The `Root` case of `RunSubject` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Root"
      readonly run: RootRun.Encoded
    }
  }
  /**
   * The `Command` case of `RunSubject`.
   *
   * @category models
   */
  export type Command = Extract<RunSubject, { readonly _tag: "Command" }>
  /**
   * The written form of the `Command` case of `RunSubject`.
   *
   * @category models
   */
  export namespace Command {
    /**
     * The `Command` case of `RunSubject` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Command"
      readonly words: ReadonlyArray<string>
    }
  }
  /**
   * The `Push` case of `RunSubject`.
   *
   * @category models
   */
  export type Push = Extract<RunSubject, { readonly _tag: "Push" }>
  /**
   * The written form of the `Push` case of `RunSubject`.
   *
   * @category models
   */
  export namespace Push {
    /**
     * The `Push` case of `RunSubject` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Push"
      readonly via: PushVia.Encoded
      readonly destination: string
      readonly head: string
      readonly base: string
    }
  }
  /**
   * The `PushStep` case of `RunSubject`.
   *
   * @category models
   */
  export type PushStep = Extract<RunSubject, { readonly _tag: "PushStep" }>
  /**
   * The written form of the `PushStep` case of `RunSubject`.
   *
   * @category models
   */
  export namespace PushStep {
    /**
     * The `PushStep` case of `RunSubject` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "PushStep"
      readonly push: string
      readonly step: string
      readonly index: number
      readonly of: number
      readonly checkout: PushCheckout.Encoded
    }
  }
  /**
   * `RunSubject` as it is written.
   *
   * @see {@link RunSubject} for the schema that distinguishes the cases including `Tier.Encoded` and `Changed.Encoded`
   * @category models
   */
  export type Encoded =
    | Tier.Encoded
    | Changed.Encoded
    | Laws.Encoded
    | Packages.Encoded
    | Types.Encoded
    | Proofs.Encoded
    | Root.Encoded
    | Command.Encoded
    | Push.Encoded
    | PushStep.Encoded
}

/**
 * A width as a record keeps it, frozen
 *
 * **Details**
 *
 * A width as a record keeps it, frozen: the width as the tool was given it, its count when it is one, the name of
 * where it came from, and the keys later steps may add. `Width` gains cases and fields; this shape does not lose a
 * line written before they came, and a source this reader does not know is still its name.
 *
 * @see {@link RecordWidth.Encoded} for fields such as `text` and `count`
 * @category models
 */
export class RecordWidth extends S.Opaque<RecordWidth, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.pipe(
      S.annotateKey({
        description: "The width as the tool was given it, 4 or 50%; for a Ceiling, the most the tool was allowed"
      })
    ),
    count: Count.pipe(
      S.annotateKey({ description: "The width as a count; none for a percentage" }),
      S.OptionFromOptionalKey
    ),
    source: S.String.pipe(
      S.annotateKey({ description: "Where it came from, the name of Width's case: Caller, Environment, HostFile, ..." })
    ),
    variable: S.String.pipe(
      S.annotateKey({ description: "The variable that gave it, when one did" }),
      S.OptionFromOptionalKey
    ),
    runs: Count.pipe(
      S.annotateKey({ description: "The check runs it was shared between, when it was shared" }),
      S.OptionFromOptionalKey
    ),
    lanes: Count.pipe(S.annotateKey({ description: "Lanes, when a later width names them" }), S.OptionFromOptionalKey),
    threads: Count.pipe(
      S.annotateKey({ description: "Threads a task may start, when a later width names them" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("RecordWidth", { description: "A width as a record keeps it, frozen" }))
) {}

export declare namespace RecordWidth {
  /**
   * `RecordWidth` as it is written.
   *
   * @see {@link RecordWidth} for the schema that checks fields such as `text` and `count`
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly count?: number
    readonly source: string
    readonly variable?: string
    readonly runs?: number
    readonly lanes?: number
    readonly threads?: number
  }
}

/**
 * A width as a record keeps it: the one place a `Width` becomes a `RecordWidth`, so a case `Width` gains is one more
 * line here. A ceiling keeps the variable that named it; a shared width keeps its lanes only when its run's part was
 * split between turbo runs, so a line of a run in one lane reads as it did before lanes came.
 *
 * @category converting
 */
export const recordWidthOf = (width: Width): RecordWidth => {
  const text = Width.widthText(width)
  const base = {
    text,
    count: PositiveIntegerText.decodeOption(text),
    source: width._tag,
    variable: O.none<string>(),
    runs: O.none<number>(),
    lanes: O.none<number>(),
    threads: O.none<number>()
  }
  return RecordWidth.make(
    Width.match(width, {
      Caller: () => base,
      Environment: ({ variable }) => ({ ...base, variable: O.some(variable) }),
      HostFile: () => base,
      Derived: () => base,
      Shared: ({ runs, lanes }) => ({ ...base, runs: O.some(runs), lanes: lanes > 1 ? O.some(lanes) : O.none() }),
      Ceiling: ({ variable }) => ({ ...base, variable: O.some(variable) }),
      Memory: () => base
    })
  )
}

/**
 * Tasks turbo started or replayed, replayed, and failed
 *
 * **Details**
 *
 * Turbo's counts for one run, from its summary's `execution`: tasks started or replayed, replayed from the cache, and
 * failed.
 *
 * @see {@link TurboCounts.Encoded} for fields such as `attempted` and `cached`
 * @category models
 */
export class TurboCounts extends S.Opaque<TurboCounts, { readonly brand: unique symbol }>()(
  S.Struct({
    attempted: Count0.pipe(S.annotateKey({ description: "Tasks turbo started or replayed" })),
    cached: Count0.pipe(S.annotateKey({ description: "Tasks replayed from the cache" })),
    failed: Count0.pipe(S.annotateKey({ description: "Tasks that failed" }))
  }).pipe($I.annotate("TurboCounts", { description: "Tasks turbo started or replayed, replayed, and failed" }))
) {}

export declare namespace TurboCounts {
  /**
   * `TurboCounts` as it is written.
   *
   * @see {@link TurboCounts} for the schema that checks fields such as `attempted` and `cached`
   * @category models
   */
  export interface Encoded {
    readonly attempted: number
    readonly cached: number
    readonly failed: number
  }
}

/**
 * A turbo run summary's counts
 *
 * **Details**
 *
 * The part of turbo's own summary of a run that a record reads: its counts.
 *
 * @see {@link TurboRunCounts.Encoded} for the `execution` field
 * @category models
 */
export class TurboRunCounts extends S.Opaque<TurboRunCounts, { readonly brand: unique symbol }>()(
  S.Struct({
    execution: TurboCounts.pipe(S.annotateKey({ description: "The run's counts" }))
  }).pipe($I.annotate("TurboRunCounts", { description: "A turbo run summary's counts" }))
) {
  static readonly FromJson = S.fromJsonString(TurboRunCounts).pipe(
    withStatics((codec) => ({
      decodeOption: S.decodeOption(codec)
    }))
  )
}

export declare namespace TurboRunCounts {
  /**
   * `TurboRunCounts` as it is written.
   *
   * @see {@link TurboRunCounts} for the schema that checks the `execution` field
   * @category models
   */
  export interface Encoded {
    readonly execution: TurboCounts.Encoded
  }
}

/**
 * One turbo run of a recorded run
 *
 * **Details**
 *
 * One turbo run inside a recorded run: the tasks asked for, its widths and where each came from, the check runs the
 * host's budget counted when it started, and turbo's counts. A run stopped while turbo ran notes that turbo run too,
 * `stopped`, with no counts.
 *
 * @see {@link TurboNote.Encoded} for fields such as `words` and `turbo`
 * @category models
 */
export class TurboNote extends S.Opaque<TurboNote, { readonly brand: unique symbol }>()(
  S.Struct({
    words: S.Array(S.String).pipe(
      S.annotateKey({ description: "The task words turbo was asked for, at most 12, then a count of the rest" })
    ),
    turbo: RecordWidth.pipe(
      S.annotateKey({ description: "Turbo's width and its source; none: turbo's own default" }),
      S.OptionFromOptionalKey
    ),
    vitest: RecordWidth.pipe(
      S.annotateKey({ description: "Vitest's workers and their source; none: vitest's own default" }),
      S.OptionFromOptionalKey
    ),
    runs: Count.pipe(
      S.annotateKey({
        description: "Check runs the budget counted at the start, this one too; none outside the budget"
      }),
      S.OptionFromOptionalKey
    ),
    counts: TurboCounts.pipe(
      S.annotateKey({ description: "Turbo's counts; none when no summary could be told to be this run's" }),
      S.OptionFromOptionalKey
    ),
    waited: S.DurationFromMillis.pipe(
      S.annotateKey({
        description:
          "How long it waited for memory before turbo started, 0 when it started at once; none in a line written before runs waited, or outside the budget"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    floorGib: S.Finite.check(S.isGreaterThan(0)).pipe(
      S.annotateKey({ description: "The memory floor it was held to, in GiB; none when no floor held it" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    stopped: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Whether the run was stopped before this turbo run ended, its counts then unknown; false in a line written before stopped runs noted theirs"
      }),
      S.withDecodingDefault(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    )
  }).pipe($I.annotate("TurboNote", { description: "One turbo run of a recorded run" }))
) {}

export declare namespace TurboNote {
  /**
   * `TurboNote` as it is written.
   *
   * @see {@link TurboNote} for the schema that checks fields such as `words` and `turbo`
   * @category models
   */
  export interface Encoded {
    readonly words: ReadonlyArray<string>
    readonly turbo?: RecordWidth.Encoded
    readonly vitest?: RecordWidth.Encoded
    readonly runs?: number
    readonly counts?: TurboCounts.Encoded
    readonly waited?: number
    readonly floorGib?: number
    readonly stopped?: boolean | undefined
  }
}

/**
 * The host when a run started
 *
 * **Details**
 *
 * The host when a run started: the CPUs this process may use, its memory, what was available, swap in use, the load
 * and the memory pressure.
 *
 * @see {@link HostLoad.Encoded} for fields such as `cpus` and `memory`
 * @category models
 */
export class HostLoad extends S.Opaque<HostLoad, { readonly brand: unique symbol }>()(
  S.Struct({
    cpus: Count.pipe(S.annotateKey({ description: "The CPUs this process may use" })),
    memory: Bytes.pipe(S.annotateKey({ description: "The host's memory" })),
    available: Bytes.pipe(S.annotateKey({ description: "Memory available, as the kernel estimates it" })),
    swapUsed: Bytes.pipe(S.annotateKey({ description: "Swap in use" })),
    load1: S.Finite.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "The load average over one minute" })
    ),
    memoryPressure10: S.Finite.check(S.isBetween({ minimum: 0, maximum: 100 })).pipe(
      S.annotateKey({ description: "PSI memory some avg10, a percentage; none where the kernel has no PSI" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("HostLoad", { description: "The host when a run started" }))
) {}

export declare namespace HostLoad {
  /**
   * `HostLoad` as it is written.
   *
   * @see {@link HostLoad} for the schema that checks fields such as `cpus` and `memory`
   * @category models
   */
  export interface Encoded {
    readonly cpus: number
    readonly memory: number
    readonly available: number
    readonly swapUsed: number
    readonly load1: number
    readonly memoryPressure10?: number
  }
}

/**
 * The host at its worst while a run went
 *
 * **Details**
 *
 * The host at its worst while a run went, from the samples: least memory available, most swap in use, most pressure.
 *
 * @see {@link HostSpan.Encoded} for fields such as `leastAvailable` and `mostSwapUsed`
 * @category models
 */
export class HostSpan extends S.Opaque<HostSpan, { readonly brand: unique symbol }>()(
  S.Struct({
    leastAvailable: Bytes.pipe(S.annotateKey({ description: "The least memory available at a sample" })),
    mostSwapUsed: Bytes.pipe(S.annotateKey({ description: "The most swap in use at a sample" })),
    mostMemoryPressure10: S.Finite.check(S.isBetween({ minimum: 0, maximum: 100 })).pipe(
      S.annotateKey({ description: "The most PSI memory some avg10 at a sample; none where the kernel has no PSI" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("HostSpan", { description: "The host at its worst while a run went" }))
) {}

export declare namespace HostSpan {
  /**
   * `HostSpan` as it is written.
   *
   * @see {@link HostSpan} for the schema that checks fields such as `leastAvailable` and `mostSwapUsed`
   * @category models
   */
  export interface Encoded {
    readonly leastAvailable: number
    readonly mostSwapUsed: number
    readonly mostMemoryPressure10?: number
  }
}

/**
 * One program of a run's tree at its heaviest
 *
 * **Details**
 *
 * One program of a run's tree at its heaviest: its most processes at once, its largest process, and its most threads
 * in one process.
 *
 * @see {@link ProgramPeak.Encoded} for fields such as `program` and `processesMost`
 * @category models
 */
export class ProgramPeak extends S.Opaque<ProgramPeak, { readonly brand: unique symbol }>()(
  S.Struct({
    program: S.String.pipe(
      S.annotateKey({
        description: "The program, as programOf names it: bun vitest, bun beep-cli laws schema-operations"
      })
    ),
    processesMost: Count0.pipe(S.annotateKey({ description: "Its most processes at one sample" })),
    largestProcess: Bytes.pipe(S.annotateKey({ description: "Its largest VmHWM of one process" })),
    threadsMost: Count0.pipe(S.annotateKey({ description: "Its most threads in one process at one sample" }))
  }).pipe($I.annotate("ProgramPeak", { description: "One program of a run's tree at its heaviest" }))
) {}

export declare namespace ProgramPeak {
  /**
   * `ProgramPeak` as it is written.
   *
   * @see {@link ProgramPeak} for the schema that checks fields such as `program` and `processesMost`
   * @category models
   */
  export interface Encoded {
    readonly program: string
    readonly processesMost: number
    readonly largestProcess: number
    readonly threadsMost: number
  }
}

/**
 * The CPU a run's process tree used
 *
 * **Details**
 *
 * The CPU a run's process tree used, or why it was not measured.
 *
 * @see {@link CpuUsage.Encoded} for the input alternatives `Measured.Encoded` and `NotMeasured.Encoded`
 * @category models
 */
export const CpuUsage = S.TaggedUnion({
  Measured: {
    time: S.DurationFromMillis.pipe(
      S.annotateKey({ description: "User and system CPU of the process and every descendant it reaped" })
    )
  },
  NotMeasured: { reason: S.String.pipe(S.annotateKey({ description: "Why it was not measured, as a sentence" })) }
}).pipe($I.annotate("CpuUsage", { description: "The CPU a run's process tree used" }))

export type CpuUsage = typeof CpuUsage.Type

export declare namespace CpuUsage {
  /**
   * The `Measured` case of `CpuUsage`.
   *
   * @category models
   */
  export type Measured = Extract<CpuUsage, { readonly _tag: "Measured" }>
  /**
   * The written form of the `Measured` case of `CpuUsage`.
   *
   * @category models
   */
  export namespace Measured {
    /**
     * The `Measured` case of `CpuUsage` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Measured"
      readonly time: number
    }
  }
  /**
   * The `NotMeasured` case of `CpuUsage`.
   *
   * @category models
   */
  export type NotMeasured = Extract<CpuUsage, { readonly _tag: "NotMeasured" }>
  /**
   * The written form of the `NotMeasured` case of `CpuUsage`.
   *
   * @category models
   */
  export namespace NotMeasured {
    /**
     * The `NotMeasured` case of `CpuUsage` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotMeasured"
      readonly reason: string
    }
  }
  /**
   * `CpuUsage` as it is written.
   *
   * @see {@link CpuUsage} for the schema that distinguishes the cases `Measured.Encoded` and `NotMeasured.Encoded`
   * @category models
   */
  export type Encoded = Measured.Encoded | NotMeasured.Encoded
}

/**
 * The memory a run's process tree held, sampled
 *
 * **Details**
 *
 * The memory a run's process tree held, sampled, or why it was not measured.
 *
 * @see {@link MemoryUsage.Encoded} for the input alternatives `Measured.Encoded` and `NotMeasured.Encoded`
 * @category models
 */
export const MemoryUsage = S.TaggedUnion({
  Measured: {
    peakAnon: Bytes.pipe(
      S.annotateKey({
        description:
          "Most, at one sample, of RssAnon summed over the tree: the number to use, missing a peak between two samples"
      })
    ),
    peakResident: Bytes.pipe(
      S.annotateKey({ description: "Most of VmRSS summed: an upper bound, a shared file page counts once per process" })
    ),
    largestProcess: Bytes.pipe(
      S.annotateKey({
        description:
          "The largest VmHWM of one process seen at a sample, the recording process included (its peak since it began)"
      })
    ),
    processesMost: Count0.pipe(S.annotateKey({ description: "The most processes of the tree at one sample" })),
    threadsMost: Count0.pipe(S.annotateKey({ description: "The most threads of the tree at one sample" })),
    samples: Count.pipe(S.annotateKey({ description: "How many samples were taken" })),
    every: S.DurationFromMillis.pipe(S.annotateKey({ description: "The time between two samples" })),
    leftRunning: Count0.pipe(
      S.annotateKey({
        description: "Descendants still alive when the run ended, any reparented out of the tree included"
      })
    ),
    heaviest: S.Array(ProgramPeak).pipe(S.annotateKey({ description: "At most eight programs, largest first" }))
  },
  NotMeasured: { reason: S.String.pipe(S.annotateKey({ description: "Why it was not measured, as a sentence" })) }
}).pipe($I.annotate("MemoryUsage", { description: "The memory a run's process tree held, sampled" }))

export type MemoryUsage = typeof MemoryUsage.Type

export declare namespace MemoryUsage {
  /**
   * The `Measured` case of `MemoryUsage`.
   *
   * @category models
   */
  export type Measured = Extract<MemoryUsage, { readonly _tag: "Measured" }>
  /**
   * The written form of the `Measured` case of `MemoryUsage`.
   *
   * @category models
   */
  export namespace Measured {
    /**
     * The `Measured` case of `MemoryUsage` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Measured"
      readonly peakAnon: number
      readonly peakResident: number
      readonly largestProcess: number
      readonly processesMost: number
      readonly threadsMost: number
      readonly samples: number
      readonly every: number
      readonly leftRunning: number
      readonly heaviest: ReadonlyArray<ProgramPeak.Encoded>
    }
  }
  /**
   * The `NotMeasured` case of `MemoryUsage`.
   *
   * @category models
   */
  export type NotMeasured = Extract<MemoryUsage, { readonly _tag: "NotMeasured" }>
  /**
   * The written form of the `NotMeasured` case of `MemoryUsage`.
   *
   * @category models
   */
  export namespace NotMeasured {
    /**
     * The `NotMeasured` case of `MemoryUsage` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotMeasured"
      readonly reason: string
    }
  }
  /**
   * `MemoryUsage` as it is written.
   *
   * @see {@link MemoryUsage} for the schema that distinguishes the cases `Measured.Encoded` and `NotMeasured.Encoded`
   * @category models
   */
  export type Encoded = Measured.Encoded | NotMeasured.Encoded
}

/**
 * What a meter window found
 *
 * **Details**
 *
 * What a meter window found when it ended: the CPU and memory of the tree, the host at its worst, and the most other
 * check runs the host's budget counted beside it. The budget counts the run files under `$HOME`, and a hook step's
 * child runs with the clone's own HOME, so the checks a push runs are not among them; history's Overlap counts them.
 *
 * @see {@link MeterReading.Encoded} for fields such as `cpu` and `memory`
 * @category models
 */
export class MeterReading extends S.Opaque<MeterReading, { readonly brand: unique symbol }>()(
  S.Struct({
    cpu: CpuUsage.pipe(S.annotateKey({ description: "The CPU the tree used" })),
    memory: MemoryUsage.pipe(S.annotateKey({ description: "The memory the tree held" })),
    host: HostSpan.pipe(
      S.annotateKey({ description: "The host at its worst; none where it could not be read" }),
      S.OptionFromOptionalKey
    ),
    besideMost: Count0.pipe(
      S.annotateKey({
        description:
          "The most other check runs the host's budget counted at a sample; a push's steps are not among them, their HOME being the clone's"
      })
    )
  }).pipe($I.annotate("MeterReading", { description: "What a meter window found" }))
) {}

export declare namespace MeterReading {
  /**
   * `MeterReading` as it is written.
   *
   * @see {@link MeterReading} for the schema that checks fields such as `cpu` and `memory`
   * @category models
   */
  export interface Encoded {
    readonly cpu: CpuUsage.Encoded
    readonly memory: MemoryUsage.Encoded
    readonly host?: HostSpan.Encoded
    readonly besideMost: number
  }
}

/**
 * How a recorded run ended
 *
 * **Details**
 *
 * How a recorded run ended: passed, failed with its exit code, stopped by a failure that is not a check's, or
 * interrupted.
 *
 * @see {@link RunOutcome.Encoded} for the input alternatives including `Passed.Encoded` and `Failed.Encoded`
 * @category models
 */
export const RunOutcome = S.TaggedUnion({
  Passed: {},
  Failed: { code: S.Int.pipe(S.annotateKey({ description: "The exit code the check failed with" })) },
  Stopped: { message: S.String.pipe(S.annotateKey({ description: "The failure that stopped it, as a sentence" })) },
  Interrupted: {}
}).pipe($I.annotate("RunOutcome", { description: "How a recorded run ended" }))

export type RunOutcome = typeof RunOutcome.Type

export declare namespace RunOutcome {
  /**
   * The `Passed` case of `RunOutcome`.
   *
   * @category models
   */
  export type Passed = Extract<RunOutcome, { readonly _tag: "Passed" }>
  /**
   * The written form of the `Passed` case of `RunOutcome`.
   *
   * @category models
   */
  export namespace Passed {
    /**
     * The `Passed` case of `RunOutcome` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Passed"
    }
  }
  /**
   * The `Failed` case of `RunOutcome`.
   *
   * @category models
   */
  export type Failed = Extract<RunOutcome, { readonly _tag: "Failed" }>
  /**
   * The written form of the `Failed` case of `RunOutcome`.
   *
   * @category models
   */
  export namespace Failed {
    /**
     * The `Failed` case of `RunOutcome` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Failed"
      readonly code: number
    }
  }
  /**
   * The `Stopped` case of `RunOutcome`.
   *
   * @category models
   */
  export type Stopped = Extract<RunOutcome, { readonly _tag: "Stopped" }>
  /**
   * The written form of the `Stopped` case of `RunOutcome`.
   *
   * @category models
   */
  export namespace Stopped {
    /**
     * The `Stopped` case of `RunOutcome` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Stopped"
      readonly message: string
    }
  }
  /**
   * The `Interrupted` case of `RunOutcome`.
   *
   * @category models
   */
  export type Interrupted = Extract<RunOutcome, { readonly _tag: "Interrupted" }>
  /**
   * The written form of the `Interrupted` case of `RunOutcome`.
   *
   * @category models
   */
  export namespace Interrupted {
    /**
     * The `Interrupted` case of `RunOutcome` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Interrupted"
    }
  }
  /**
   * `RunOutcome` as it is written.
   *
   * @see {@link RunOutcome} for the schema that distinguishes the cases including `Passed.Encoded` and `Failed.Encoded`
   * @category models
   */
  export type Encoded = Passed.Encoded | Failed.Encoded | Stopped.Encoded | Interrupted.Encoded
}

/**
 * How many paths a record keeps of the change a run covered before it only counts the rest.
 *
 * @category constants
 */
export const coveredPathsKept = 100

/**
 * The paths a run's change covered
 *
 * **Details**
 *
 * The paths a run's change covered, paths only and never what a file holds: for `check:changed`, the paths changed
 * since its merge base with main, the working tree's and untracked ones included; for a push, the paths the merge it
 * checked changes against main. A run that covers the whole tree keeps none. `count` is every path; `paths` is the
 * first `coveredPathsKept` of them in path order. The bound follows a turbo note's words, which keep 12 and count the
 * rest: 100 paths of about 80 characters is some 8 KB, so a wide change never fills the 8 MiB file a host rotates,
 * while most changes are kept whole.
 *
 * @see {@link CoveredPaths.Encoded} for the `count` and `paths` fields
 * @category models
 */
export class CoveredPaths extends S.Opaque<CoveredPaths, { readonly brand: unique symbol }>()(
  S.Struct({
    count: Count0.pipe(S.annotateKey({ description: "How many paths the change covered, kept or not" })),
    paths: S.Array(S.String)
      .check(S.isMaxLength(coveredPathsKept))
      .pipe(S.annotateKey({ description: "The first paths in path order, at most 100" }))
  }).pipe($I.annotate("CoveredPaths", { description: "The paths a run's change covered" }))
) {}

export declare namespace CoveredPaths {
  /**
   * `CoveredPaths` as it is written.
   *
   * @see {@link CoveredPaths} for the schema that checks the `count` and `paths` fields
   * @category models
   */
  export interface Encoded {
    readonly count: number
    readonly paths: ReadonlyArray<string>
  }
}

/**
 * The paths of a change as a record keeps them: each once, in path order, the first `coveredPathsKept`, and the count
 * of all.
 *
 * **Example** (A change of three paths)
 *
 * ```ts
 * import { coveredPathsOf } from "./CheckRecord.schema.ts"
 *
 * coveredPathsOf(["b.ts", "a.md", "b.ts"]).paths
 * // => ["a.md", "b.ts"]
 * ```
 *
 * @category constructors
 */
export const coveredPathsOf = (changed: ReadonlyArray<string>): CoveredPaths => {
  const each = A.sort(A.dedupe(changed), Order.String)
  return CoveredPaths.make({ count: each.length, paths: A.take(each, coveredPathsKept) })
}

/**
 * Whether a run is one of a change, which says the paths it covered itself: `check:changed`, a push, or a push's step
 * (its push's paths). Any other run checks the whole tree, and its record keeps the branch's paths against main.
 *
 * @category predicates
 */
export const ofAChange = RunSubject.isAnyOf(["Changed", "Push", "PushStep"])

/**
 * One line of a host's check records
 *
 * **Details**
 *
 * One line of a host's check records. A run writes `Started` when it begins and `Ended` when it ends; both carry `v:
 * 1` and the run's id. `Started` holds the recording process's pid and its start time, so a pid the kernel gave to
 * another process later is never taken for the run.
 *
 * @see {@link CheckRecordLine.Encoded} for the input alternatives `Started.Encoded` and `Ended.Encoded`
 * @category models
 */
export const CheckRecordLine = S.TaggedUnion({
  Started: {
    v: S.Literal(1).pipe(S.annotateKey({ description: "The record's version" })),
    id: RecordId.pipe(S.annotateKey({ description: "The run's id" })),
    pid: Count.pipe(S.annotateKey({ description: "The recording process" })),
    startTicks: Count0.pipe(
      S.annotateKey({ description: "The recording process's start, field 22 of its stat; none without /proc" }),
      S.OptionFromOptionalKey
    ),
    host: S.String.pipe(S.annotateKey({ description: "The host's name" })),
    ci: S.Boolean.pipe(S.annotateKey({ description: "Whether it ran on CI" })),
    label: RunLabel.pipe(S.annotateKey({ description: "BEEP_CHECK_LABEL, when it was set" }), S.OptionFromOptionalKey),
    subject: RunSubject.pipe(S.annotateKey({ description: "What ran" })),
    worktree: S.String.pipe(S.annotateKey({ description: "The worktree it ran in" })),
    commit: S.String.pipe(
      S.annotateKey({ description: "The commit checked; none when git could not say" }),
      S.OptionFromOptionalKey
    ),
    args: S.Array(S.String).pipe(S.annotateKey({ description: "The words it was given" })),
    at: S.DateTimeUtcFromMillis.pipe(S.annotateKey({ description: "When it started" })),
    beside: Count0.pipe(
      S.annotateKey({
        description:
          "Other check runs the host's budget counted at the start; a push's steps are not among them, their HOME being the clone's"
      })
    ),
    load: HostLoad.pipe(
      S.annotateKey({ description: "The host at the start; none where it could not be read" }),
      S.OptionFromOptionalKey
    )
  },
  Ended: {
    v: S.Literal(1).pipe(S.annotateKey({ description: "The record's version" })),
    id: RecordId.pipe(S.annotateKey({ description: "The run's id, as its Started line has it" })),
    at: S.DateTimeUtcFromMillis.pipe(S.annotateKey({ description: "When it ended" })),
    outcome: RunOutcome.pipe(S.annotateKey({ description: "How it ended" })),
    cpu: CpuUsage.pipe(S.annotateKey({ description: "The CPU its tree used" })),
    memory: MemoryUsage.pipe(S.annotateKey({ description: "The memory its tree held" })),
    host: HostSpan.pipe(
      S.annotateKey({ description: "The host at its worst; none where it could not be read" }),
      S.OptionFromOptionalKey
    ),
    besideMost: Count0.pipe(
      S.annotateKey({
        description:
          "The most other check runs the host's budget counted at a sample; a push's steps are not among them, their HOME being the clone's"
      })
    ),
    turbo: S.Array(TurboNote).pipe(S.annotateKey({ description: "Each turbo run it made, in order" })),
    covered: CoveredPaths.pipe(
      S.annotateKey({
        description:
          "The paths its change covered; none for a run of the whole tree, one that ended before it read them, or a line written before runs kept them"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }
}).pipe(
  $I.annotate("CheckRecordLine", { description: "One line of a host's check records" }),
  withStatics((schema) => ({
    encodeResult: S.encodeResult(schema)
  }))
)

export type CheckRecordLine = typeof CheckRecordLine.Type

export declare namespace CheckRecordLine {
  /**
   * The `Started` case of `CheckRecordLine`.
   *
   * @category models
   */
  export type Started = Extract<CheckRecordLine, { readonly _tag: "Started" }>
  /**
   * The written form of the `Started` case of `CheckRecordLine`.
   *
   * @category models
   */
  export namespace Started {
    /**
     * The `Started` case of `CheckRecordLine` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Started"
      readonly v: 1
      readonly id: string
      readonly pid: number
      readonly startTicks?: number
      readonly host: string
      readonly ci: boolean
      readonly label?: string
      readonly subject: RunSubject.Encoded
      readonly worktree: string
      readonly commit?: string
      readonly args: ReadonlyArray<string>
      readonly at: number
      readonly beside: number
      readonly load?: HostLoad.Encoded
    }
  }
  /**
   * The `Ended` case of `CheckRecordLine`.
   *
   * @category models
   */
  export type Ended = Extract<CheckRecordLine, { readonly _tag: "Ended" }>
  /**
   * The written form of the `Ended` case of `CheckRecordLine`.
   *
   * @category models
   */
  export namespace Ended {
    /**
     * The `Ended` case of `CheckRecordLine` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Ended"
      readonly v: 1
      readonly id: string
      readonly at: number
      readonly outcome: RunOutcome.Encoded
      readonly cpu: CpuUsage.Encoded
      readonly memory: MemoryUsage.Encoded
      readonly host?: HostSpan.Encoded
      readonly besideMost: number
      readonly turbo: ReadonlyArray<TurboNote.Encoded>
      readonly covered?: CoveredPaths.Encoded
    }
  }
  /**
   * `CheckRecordLine` as it is written.
   *
   * @see {@link CheckRecordLine} for the schema that distinguishes the cases `Started.Encoded` and `Ended.Encoded`
   * @category models
   */
  export type Encoded = Started.Encoded | Ended.Encoded
}

/**
 * One line of a host's check records, as JSON text
 *
 * **Details**
 *
 * A line of the records file as text: one JSON line that decodes to a `CheckRecordLine`. A reader decodes each with
 * `S.decodeUnknownOption`, so a broken line or one of a later version is counted and passed over.
 *
 * @see {@link CheckRecordText.Encoded} for the check record text supplied as a string
 * @see {@link CheckRecordLine} for the record decoded from a line of text
 * @category models
 */
export const CheckRecordText = S.fromJsonString(CheckRecordLine).pipe(
  $I.annotate("CheckRecordText", { description: "One line of a host's check records, as JSON text" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeOption: S.decodeOption(schema),
    decodeUnknownOption: S.decodeUnknownOption(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)

export type CheckRecordText = typeof CheckRecordText.Type

export declare namespace CheckRecordText {
  /**
   * `CheckRecordText` as it is written.
   *
   * @see {@link CheckRecordText} for the schema that checks the check record text supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A recorded run as history shows it
 *
 * **Details**
 *
 * A recorded run as history shows it: both lines; only `Started` while the process that wrote it lives; or only
 * `Started` once it is gone, killed or cut off.
 *
 * @see {@link HistoryRun.Encoded} for the input alternatives including `Finished.Encoded` and `Going.Encoded`
 * @see {@link CheckRecordLine} for the start and end entries that make up a run
 * @category models
 */
export const HistoryRun = S.TaggedUnion({
  Finished: {
    started: CheckRecordLine.cases.Started.pipe(S.annotateKey({ description: "The run's first line" })),
    ended: CheckRecordLine.cases.Ended.pipe(S.annotateKey({ description: "The run's last line" }))
  },
  Going: {
    started: CheckRecordLine.cases.Started.pipe(
      S.annotateKey({ description: "The run's first line; its process, pid and start time both, still lives" })
    )
  },
  Unended: {
    started: CheckRecordLine.cases.Started.pipe(
      S.annotateKey({ description: "The run's first line; its process is gone and wrote no last line" })
    )
  }
}).pipe($I.annotate("HistoryRun", { description: "A recorded run as history shows it" }), withJsonText)

export type HistoryRun = typeof HistoryRun.Type

export declare namespace HistoryRun {
  /**
   * The `Finished` case of `HistoryRun`.
   *
   * @category models
   */
  export type Finished = Extract<HistoryRun, { readonly _tag: "Finished" }>
  /**
   * The written form of the `Finished` case of `HistoryRun`.
   *
   * @category models
   */
  export namespace Finished {
    /**
     * The `Finished` case of `HistoryRun` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Finished"
      readonly started: CheckRecordLine.Started.Encoded
      readonly ended: CheckRecordLine.Ended.Encoded
    }
  }
  /**
   * The `Going` case of `HistoryRun`.
   *
   * @category models
   */
  export type Going = Extract<HistoryRun, { readonly _tag: "Going" }>
  /**
   * The written form of the `Going` case of `HistoryRun`.
   *
   * @category models
   */
  export namespace Going {
    /**
     * The `Going` case of `HistoryRun` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Going"
      readonly started: CheckRecordLine.Started.Encoded
    }
  }
  /**
   * The `Unended` case of `HistoryRun`.
   *
   * @category models
   */
  export type Unended = Extract<HistoryRun, { readonly _tag: "Unended" }>
  /**
   * The written form of the `Unended` case of `HistoryRun`.
   *
   * @category models
   */
  export namespace Unended {
    /**
     * The `Unended` case of `HistoryRun` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unended"
      readonly started: CheckRecordLine.Started.Encoded
    }
  }
  /**
   * `HistoryRun` as it is written.
   *
   * @see {@link HistoryRun} for the schema that distinguishes the cases including `Finished.Encoded` and `Going.Encoded`
   * @category models
   */
  export type Encoded = Finished.Encoded | Going.Encoded | Unended.Encoded
}

/**
 * The process that wrote a Started line
 *
 * **Details**
 *
 * The process that wrote a `Started` line, as a reader asks whether it still lives: its pid and, where `/proc` gave
 * one, its start time.
 *
 * @see {@link RecordingProcess.Encoded} for the `pid` and `startTicks` fields
 * @see {@link CheckRecordLine} for the started entry that supplies the process id and start ticks
 * @category models
 */
export class RecordingProcess extends S.Opaque<RecordingProcess, { readonly brand: unique symbol }>()(
  S.Struct({
    pid: Count.pipe(S.annotateKey({ description: "The recording process" })),
    startTicks: Count0.pipe(S.annotateKey({ description: "Its start, field 22 of its stat" }), S.OptionFromOptionalKey)
  }).pipe($I.annotate("RecordingProcess", { description: "The process that wrote a Started line" }))
) {}

export declare namespace RecordingProcess {
  /**
   * `RecordingProcess` as it is written.
   *
   * @see {@link RecordingProcess} for the schema that checks the `pid` and `startTicks` fields
   * @category models
   */
  export interface Encoded {
    readonly pid: number
    readonly startTicks?: number
  }
}

/**
 * The runs of a host's lines, in the order their `Started` lines came: a `Started` with its `Ended` is `Finished`; one
 * without is `Going` when `alive` says its process lives (the same pid with the same start time) and `Unended` when
 * not. An `Ended` with no `Started` is passed over.
 *
 * @category getters
 */
export const historyRuns = (input: {
  readonly lines: ReadonlyArray<CheckRecordLine>
  readonly alive: (process: RecordingProcess) => boolean
}): ReadonlyArray<HistoryRun> => {
  // The Ended lines by id, the first of an id kept, so each Started line finds its end at once.
  const ended = HashMap.fromIterable(
    A.reverse(A.map(A.filter(input.lines, CheckRecordLine.guards.Ended), (line) => [line.id, line] as const))
  )
  return A.map(A.filter(input.lines, CheckRecordLine.guards.Started), (started): HistoryRun => {
    const end = HashMap.get(ended, started.id)
    if (O.isSome(end)) return HistoryRun.cases.Finished.make({ started, ended: end.value })
    return input.alive(RecordingProcess.make({ pid: started.pid, startTicks: started.startTicks }))
      ? HistoryRun.cases.Going.make({ started })
      : HistoryRun.cases.Unended.make({ started })
  })
}

/**
 * Which recorded runs history prints
 *
 * **Details**
 *
 * Which recorded runs `check history` prints: the newest `last` after the rest of the filter, started at or after
 * `since`, of one kind, in one worktree, under one label, and a push's steps only when `steps` says so.
 *
 * @see {@link HistoryFilter.Encoded} for fields such as `last` and `since`
 * @category models
 */
export class HistoryFilter extends S.Opaque<HistoryFilter, { readonly brand: unique symbol }>()(
  S.Struct({
    last: Count.pipe(S.annotateKey({ description: "The newest runs printed, after the rest of the filter" })),
    since: S.DateTimeUtc.pipe(S.annotateKey({ description: "Runs started at or after it" }), S.OptionFromOptionalKey),
    kind: RunKind.pipe(S.annotateKey({ description: "Runs of this kind only" }), S.OptionFromOptionalKey),
    worktree: S.String.pipe(S.annotateKey({ description: "Runs in this worktree only" }), S.OptionFromOptionalKey),
    label: RunLabel.pipe(S.annotateKey({ description: "Runs under this label only" }), S.OptionFromOptionalKey),
    steps: S.Boolean.pipe(S.annotateKey({ description: "Whether a push's steps are printed under it" }))
  }).pipe($I.annotate("HistoryFilter", { description: "Which recorded runs history prints" }))
) {}

export declare namespace HistoryFilter {
  /**
   * `HistoryFilter` as it is written.
   *
   * @see {@link HistoryFilter} for the schema that checks fields such as `last` and `since`
   * @category models
   */
  export interface Encoded {
    readonly last: number
    readonly since?: DateTime.Utc
    readonly kind?: RunKind.Encoded
    readonly worktree?: string
    readonly label?: string
    readonly steps: boolean
  }
}

/**
 * What a recording starts from
 *
 * **Details**
 *
 * What starts a recording: what runs, the words it was given, and where; none: the recorder reads the repository's
 * root and `git rev-parse HEAD`. The hook names its own (the source worktree and the pushed head).
 *
 * @see {@link RunStart.Encoded} for fields such as `subject` and `args`
 * @category models
 */
export class RunStart extends S.Opaque<RunStart, { readonly brand: unique symbol }>()(
  S.Struct({
    subject: RunSubject.pipe(S.annotateKey({ description: "What runs" })),
    args: S.Array(S.String).pipe(S.annotateKey({ description: "The words it was given" })),
    where: S.Struct({
      worktree: S.String.pipe(S.annotateKey({ description: "The worktree the run checks" })),
      commit: S.String.pipe(S.annotateKey({ description: "The commit it checks" }), S.OptionFromOptionalKey)
    }).pipe(
      S.annotateKey({ description: "Where it runs; none: the repository's root and its HEAD" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("RunStart", { description: "What a recording starts from" }))
) {}

export declare namespace RunStart {
  /**
   * `RunStart` as it is written.
   *
   * @see {@link RunStart} for the schema that checks fields such as `subject` and `args`
   * @category models
   */
  export interface Encoded {
    readonly subject: RunSubject.Encoded
    readonly args: ReadonlyArray<string>
    readonly where?: {
      readonly worktree: string
      readonly commit?: string
    }
  }
}

/** What tells one kind of run from another by the memory it takes: its case, and which tier, laws or step it ran. */
const sizeKey = RunSubject.match({
  Tier: ({ tier }) => `Tier ${tier}`,
  Changed: () => "Changed",
  Laws: ({ shard }) => `Laws ${shard}`,
  Packages: () => "Packages",
  Types: () => "Types",
  Proofs: ({ nightly }) => `Proofs ${nightly}`,
  Root: ({ run }) => `Root ${run}`,
  Command: ({ words }) => `Command ${A.join(words, " ")}`,
  Push: () => "Push",
  PushStep: ({ step }) => `PushStep ${step}`
})

/** How many of the newest runs of a kind known to have done its work reach back over what the next one may hold. */
const runsWeighed = 20

/** Whether a run of `subject` has turbo run its tasks: every kind does, but a command that is not turbo itself. */
const runsTurbo = (subject: RunSubject): boolean =>
  !RunSubject.guards.Command(subject) || O.contains(A.head(subject.words), "turbo")

/** Whether turbo's own counts say it ran at least one task of a run, and did not take them all from the cache. */
const ranATask = (notes: ReadonlyArray<TurboNote>): boolean =>
  A.some(notes, (note) => O.exists(note.counts, ({ attempted, cached }) => attempted > cached))

/**
 * The most private memory a run of `subject` may be expected to hold, in KiB: the most any measured run of its kind
 * held since the twentieth-newest one known to have done its work, or ever where fewer are known; none when no run of
 * its kind was measured.
 *
 * **Details**
 *
 * For a kind that runs turbo, a run is known to have done its work when turbo's counts say it ran at least one task
 * itself. One that replayed the cache, or was refused before any task, holds almost nothing: it takes no place among
 * the twenty, so many of them never push a heavy run out. One stopped while turbo worked has no counts either, and may
 * have held the most of all, so what it held still counts. Where no run is known to have done its work, the answer is
 * at least `unmeasuredPeakKib`. Every run of a command that is not turbo did its work.
 *
 * It takes the most and not the middle, since a run of the same kind may replay most of its tasks and the next one run
 * them all.
 *
 * @category getters
 */
export const expectedPeakKib = (input: {
  readonly lines: ReadonlyArray<CheckRecordLine>
  readonly subject: RunSubject
}): O.Option<number> => {
  const kind = sizeKey(input.subject)
  const measured = A.filterMap(
    historyRuns({ lines: input.lines, alive: () => false }),
    Filter.fromPredicateOption((run) =>
      HistoryRun.guards.Finished(run) && sizeKey(run.started.subject) === kind
        ? MemoryUsage.match(run.ended.memory, {
            Measured: ({ peakAnon }) =>
              O.map(ByteSize.toNumber(peakAnon), (peak) => ({ peak, turbo: run.ended.turbo })),
            NotMeasured: () => O.none()
          })
        : O.none()
    )
  )
  if (A.isReadonlyArrayEmpty(measured)) return O.none()
  const worked = runsTurbo(input.subject) ? A.filter(measured, ({ turbo }) => ranATask(turbo)) : measured
  const recent = O.match(A.get(worked, worked.length - runsWeighed), {
    onNone: () => measured,
    onSome: (oldest) => A.dropWhile(measured, (run) => run !== oldest)
  })
  const most = A.reduce(recent, 0, (sofar, { peak }) => Math.max(sofar, peak))
  return O.some(Math.max(A.isReadonlyArrayEmpty(worked) ? unmeasuredPeakKib : 1, Math.ceil(most / 1024)))
}

/** How many task words a note keeps before it counts the rest. */
const noteWordsKept = 12

/**
 * The task words of a turbo command as a note keeps them: the words after `turbo run` up to `--` that are not flags,
 * at most twelve, then one word counting the rest; a command that is not `turbo run` keeps its words that are not
 * flags. A line stays small however many tasks a run names.
 *
 * **Example** (The task words of a turbo run)
 *
 * ```ts
 * import { noteWords } from "./CheckRecord.schema.ts"
 *
 * noteWords(["x", "turbo", "run", "check", "lint", "--filter=a"])
 * // => ["check", "lint"]
 * ```
 *
 * @category getters
 */
export const noteWords = (args: ReadonlyArray<string>): ReadonlyArray<string> => {
  const turbo = A.findFirstIndex(
    args,
    (word, index) => word === "turbo" && A.get(args, index + 1).pipe(O.contains("run"))
  )
  const after = O.match(turbo, { onNone: () => args, onSome: (index) => A.drop(args, index + 2) })
  const before = O.match(
    A.findFirstIndex(after, (word) => word === "--"),
    { onNone: () => after, onSome: (index) => A.take(after, index) }
  )
  const words = A.filter(before, (word) => !Str.startsWith("-")(word))
  return words.length > noteWordsKept
    ? [...A.take(words, noteWordsKept), `and ${words.length - noteWordsKept} more`]
    : words
}

/** A run's time on the clock as a sentence says it: whole seconds, or milliseconds under one. */
const wallText = (input: { readonly from: DateTime.Utc; readonly to: DateTime.Utc }): string => {
  const millis = Math.max(0, DateTime.toEpochMillis(input.to) - DateTime.toEpochMillis(input.from))
  return millis < 1000 ? `${millis} ms` : Duration.format(Duration.millis(Math.round(millis / 1000) * 1000))
}

/** What a run is called at the head of its sentence: a push's step and the push by name, the rest by id. */
const sentenceHead = (started: CheckRecordLine.Started): string =>
  RunSubject.match(started.subject, {
    Tier: () => `Recorded ${started.id}`,
    Changed: () => `Recorded ${started.id}`,
    Laws: () => `Recorded ${started.id}`,
    Packages: () => `Recorded ${started.id}`,
    Types: () => `Recorded ${started.id}`,
    Proofs: () => `Recorded ${started.id}`,
    Root: () => `Recorded ${started.id}`,
    Command: () => `Recorded ${started.id}`,
    Push: ({ destination }) => `RECORD push ${destination} (${started.id})`,
    PushStep: ({ step }) => `RECORD ${step} (${started.id})`
  })

/**
 * What a meter window found, as a sentence says it: the CPU of the tree, the most memory the tree held at one sample
 * and in how many processes, and the least memory the host had available; what was not measured is said with why.
 *
 * @category formatting
 */
export const readingText = (reading: Pick<MeterReading, "cpu" | "memory" | "host">): string => {
  const cpu = CpuUsage.match(reading.cpu, {
    Measured: ({ time }) => `${cpuSecondsText(time)} of CPU`,
    NotMeasured: ({ reason }) => `CPU not measured (${reason})`
  })
  const memory = MemoryUsage.match(reading.memory, {
    Measured: ({ peakAnon, peakResident, processesMost, samples }) => {
      const held = `${byteSizeText(peakAnon)} private (${byteSizeText(peakResident)} resident) in ${processesMost} ${processesMost === 1 ? "process" : "processes"}`
      // The first and the last sample fall before the run's children start and after they end.
      return samples < 3
        ? `memory seen only at its start and end, ${held}, since it ended before a sample fell while it ran`
        : `the most memory at one of ${samples} samples ${held}`
    },
    NotMeasured: ({ reason }) => `memory not measured (${reason})`
  })
  const host = O.match(reading.host, {
    onNone: () => "",
    onSome: (span) => `; the host had ${byteSizeText(span.leastAvailable)} available at least`
  })
  return `${cpu}, ${memory}${host}`
}

/**
 * The one line a run prints when it ends: its time on the clock, the CPU of its tree, the most memory the tree held
 * at one sample and in how many processes, and the least memory the host had available; what was not measured is said
 * with why.
 *
 * **Details**
 *
 * A run that passed reads, for instance, "Recorded mi4x-1a2b: 5m 21s, 1,840 s of CPU, the most memory at one of 160
 * samples 9.4 GiB private (14.1 GiB resident) in 63 processes; the host had 61.2 GiB available at least. bun run beep
 * check history lists it." The memory is the most seen at a sample, so a peak between two samples is missed: it is
 * at most what the tree held at its worst, never more. A run that ended before a sample fell while it ran (its first
 * and last samples fall before its children start and after they end) says its memory was seen only at its start
 * and end.
 *
 * @category formatting
 */
export const runSentence = (run: {
  readonly started: CheckRecordLine.Started
  readonly ended: CheckRecordLine.Ended
}): string => {
  const { started, ended } = run
  const outcome = RunOutcome.match(ended.outcome, {
    Passed: () => "",
    Failed: ({ code }) => `, failed with exit ${code}`,
    Stopped: () => ", stopped",
    Interrupted: () => ", interrupted"
  })
  return `${sentenceHead(started)}: ${wallText({ from: started.at, to: ended.at })}${outcome}, ${readingText(ended)}. bun run beep check history lists it.`
}

/**
 * The size past which a host's records file is moved to an archive before the next `Ended` line.
 *
 * @category constants
 */
export const recordLimit = ByteSize.mebibytes(8)

/**
 * How many archives of a host's records are kept, newest by name.
 *
 * @category constants
 */
export const archivesKept = 3

/**
 * The time between two samples of a meter window.
 *
 * @category constants
 */
export const sampleEvery = Duration.seconds(2)

/**
 * Every how many samples the meter counts the other check runs on the host.
 *
 * @category constants
 */
export const besideEverySamples = 5

/**
 * How many programs a record keeps in `heaviest`.
 *
 * @category constants
 */
export const heaviestKept = 8

/**
 * Clock ticks a second, USER_HZ: 100 on every mainstream Linux (`getconf CLK_TCK`); a host with another USER_HZ is
 * not supported, and its CPU numbers would be off by the ratio.
 *
 * @category constants
 */
export const clockTicksPerSecond = 100

/**
 * The variable whose value names the recording that already measures this process's tree: a hook step's child
 * records nothing of its own.
 *
 * @category constants
 */
export const recordedByVariable = "BEEP_CHECK_RECORDED_BY"

/**
 * The variable that turns recording off when it is `0`.
 *
 * @category constants
 */
export const recordVariable = "BEEP_CHECK_RECORD"

/**
 * The variable whose value labels the runs it starts.
 *
 * @category constants
 */
export const labelVariable = "BEEP_CHECK_LABEL"
