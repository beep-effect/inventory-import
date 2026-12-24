/**
 * What the three sync commands (`version-sync`, `config-sync`, `deps update`) share: a place whose text differs from
 * what it is derived from, the three ways a command can treat it, and the lines it prints.
 *
 * **Details**
 *
 * A command first plans: it reads the tree and hands back places and problems, and writes nothing. Only `settle`
 * writes, and only in the `write` mode, so a test reads the plan of a fixture, has it written, and plans again.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "./Cli.errors.ts"
import { Repo } from "./Repo.service.ts"
import { err, out } from "./Report.schema.ts"
import { $I } from "./internal/identity.ts"
import { plural } from "./internal/reportFormatting.ts"

/**
 * Name the places that differ, rewrite them, or say what would be written
 *
 * **Details**
 *
 * What a sync command does with a place that differs: `Check` names it and fails, `Write` rewrites it, `DryRun`
 * says what `Write` would do and changes nothing.
 *
 * @see {@link Mode.Encoded} for the input alternatives including `"Check"` and `"Write"`
 * @category models
 */
export const Mode = LiteralKit(["Check", "Write", "DryRun"]).pipe(
  $I.annotate("Mode", { description: "Name the places that differ, rewrite them, or say what would be written" })
)

export type Mode = typeof Mode.Type

export declare namespace Mode {
  /**
   * The encoded value of `Mode`, written out.
   *
   * @see {@link Mode} for the schema that distinguishes the cases including `"Check"` and `"Write"`
   * @category models
   */
  export type Encoded = "Check" | "Write" | "DryRun"
}

/**
 * The mode two flags ask for: `--dry-run` wins over `--write`, and with neither the command only checks.
 *
 * @category converting
 */
export const modeOf = (flags: { readonly write: boolean; readonly dryRun: boolean }): Mode =>
  flags.dryRun ? "DryRun" : flags.write ? "Write" : "Check"

// One segment of a path: any name but `.` and `..`, with no `/` and no NUL. Written without a lookahead, which the
// schema's generator cannot read.
const segment = String.raw`(?:[^/\0.][^/\0]*|\.[^/\0.][^/\0]*|\.\.[^/\0]+)`

/**
 * A file from the repository's root: relative, with no . or .. segment, so it stays inside it
 *
 * **Details**
 *
 * A file named from the repository's root: relative, and with no `.` or `..` segment, so joined to the root it
 * stays inside the repository. `settle` writes to it.
 *
 * @see {@link RepoFile.Encoded} for the repo file supplied as a string
 * @category models
 */
export const RepoFile = S.String.check(
  S.isMaxLength(1024),
  S.isPattern(new RegExp(`^(?:${segment}/)*${segment}$`))
).pipe(
  $I.annotate("RepoFile", {
    description: "A file from the repository's root: relative, with no . or .. segment, so it stays inside it"
  })
)

export type RepoFile = typeof RepoFile.Type

export declare namespace RepoFile {
  /**
   * The encoded value of `RepoFile`, written out.
   *
   * @see {@link RepoFile} for the schema that checks the repo file supplied as a string
   * @category models
   */
  export type Encoded = string
}

/** A line of a file, from 1. */
const LineNumber = S.Int.check(S.isGreaterThanOrEqualTo(1))

/**
 * A place whose text differs from its source, and the text that repairs it
 *
 * **Details**
 *
 * One place whose text is not what it is derived from: where it is, what is there, what belongs there, and the
 * stretch of the file to replace. The stretch starts at or before it ends, so a repair never writes a part of the
 * file twice.
 *
 * @see {@link Drift.Encoded} for fields such as `file` and `line`
 * @see {@link RepoFile} for the path that identifies the file to repair
 * @category models
 */
export class Drift extends S.Class<Drift, { readonly brand: unique symbol }>($I.id("Drift"))(
  S.Struct({
    file: RepoFile.pipe(S.annotateKey({ description: "The file, from the repository's root" })),
    line: LineNumber.pipe(S.annotateKey({ description: "The line the place is on, from 1" })),
    what: S.String.pipe(S.annotateKey({ description: "What the place states, and what it is derived from" })),
    found: S.String.pipe(S.annotateKey({ description: "What is written there" })),
    expected: S.String.pipe(S.annotateKey({ description: "What its source says belongs there" })),
    start: S.Natural.pipe(
      S.annotateKey({ description: "Where the text to replace starts, as an offset into the file" })
    ),
    end: S.Natural.pipe(S.annotateKey({ description: "Where it ends: the offset after its last character" })),
    text: S.String.pipe(S.annotateKey({ description: "The text that replaces it" }))
  }).check(
    S.makeFilter((drift: { readonly start: number; readonly end: number }) => drift.start <= drift.end, {
      expected: "a stretch that starts at or before it ends"
    })
  ),
  { description: "A place whose text differs from its source, and the text that repairs it" }
) {
  static readonly decodeOption = S.decodeOption(Drift)
}

export declare namespace Drift {
  /**
   * The encoded value of `Drift`, written out.
   *
   * @see {@link Drift} for the schema that checks fields such as `file` and `line`
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly line: number
    readonly what: string
    readonly found: string
    readonly expected: string
    readonly start: number
    readonly end: number
    readonly text: string
  }
}

/**
 * Whether two repairs of one file touch the same characters. The same stretch with the same text is one repair
 * twice, which `repaired` writes once; any other two that meet would write some characters twice.
 */
const clash: {
  (b: Drift): (a: Drift) => boolean
  (a: Drift, b: Drift): boolean
} = dual(
  2,
  (a: Drift, b: Drift): boolean =>
    a.file === b.file &&
    !(a.start === b.start && a.end === b.end && a.text === b.text) &&
    (a.start === b.start || (a.start < b.end && b.start < a.end))
)

/**
 * Something the command cannot repair, as a sentence a person can act on
 *
 * **Details**
 *
 * Something a sync command found that it cannot repair itself: two sources that disagree, a path that names
 * nothing, a package no list covers.
 *
 * @see {@link Problem.Encoded} for the `file` and `message` fields
 * @category models
 */
export class Problem extends S.Class<Problem, { readonly brand: unique symbol }>($I.id("Problem"))(
  {
    file: S.String.pipe(S.annotateKey({ description: "The file the problem is in, from the repository's root" })),
    message: S.String.pipe(S.annotateKey({ description: "What is wrong and what a person does about it" }))
  },
  { description: "Something the command cannot repair, as a sentence a person can act on" }
) {}

export declare namespace Problem {
  /**
   * The encoded value of `Problem`, written out.
   *
   * @see {@link Problem} for the schema that checks the `file` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly message: string
  }
}

/**
 * The places a sync command compared, those that differ, and what it cannot repair
 *
 * **Details**
 *
 * What a command planned: the places it looked at, the ones that differ, and what it cannot repair.
 *
 * @see {@link Plan.Encoded} for fields such as `checked` and `drifts`
 * @category models
 */
export class Plan extends S.Class<Plan, { readonly brand: unique symbol }>($I.id("Plan"))(
  {
    checked: S.Natural.pipe(S.annotateKey({ description: "How many places were compared with their source" })),
    drifts: S.Array(Drift)
      .check(
        S.makeFilter(
          (drifts: ReadonlyArray<Drift>) =>
            A.every(drifts, (a, i) => A.every(A.drop(drifts, i + 1), (b) => !clash(a, b))),
          { expected: "repairs of a file that do not touch the same characters" }
        )
      )
      .pipe(
        S.annotateKey({ description: "The places that differ, each with its repair" }),
        S.withConstructorDefault(Effect.succeed([]))
      ),
    problems: S.Array(Problem).pipe(
      S.annotateKey({ description: "What the command cannot repair" }),
      S.withConstructorDefault(Effect.succeed([]))
    )
  },
  { description: "The places a sync command compared, those that differ, and what it cannot repair" }
) {
  static readonly decodeOption = S.decodeOption(Plan)
}

export declare namespace Plan {
  /**
   * The encoded value of `Plan`, written out.
   *
   * @see {@link Plan} for the schema that checks fields such as `checked` and `drifts`
   * @category models
   */
  export interface Encoded {
    readonly checked: number
    readonly drifts: ReadonlyArray<Drift.Encoded>
    readonly problems: ReadonlyArray<Problem.Encoded>
  }
}

/**
 * Several plans as one.
 *
 * @category combinators
 */
export const mergePlans = (plans: ReadonlyArray<Plan>): Plan =>
  Plan.make({
    checked: A.reduce(plans, 0, (sum, plan) => sum + plan.checked),
    drifts: A.flatMap(plans, (plan) => plan.drifts),
    problems: A.flatMap(plans, (plan) => plan.problems)
  })

const place = {
  file: S.String.pipe(S.annotateKey({ description: "The file, from the repository's root" })),
  line: S.Int.pipe(S.annotateKey({ description: "The line, from 1" })),
  what: S.String.pipe(S.annotateKey({ description: "What the place states, and what it is derived from" })),
  found: S.String.pipe(S.annotateKey({ description: "What is written there" })),
  expected: S.String.pipe(S.annotateKey({ description: "What belongs there" }))
}
const command = S.String.pipe(S.annotateKey({ description: "The command's name, as its root script is called" }))

/**
 * What a sync command found, wrote or would write
 *
 * **Details**
 *
 * What a sync command says: everything agrees, or each place that differs (named, written, or to be written) and
 * each problem it cannot repair.
 *
 * @see {@link SyncFinding.Encoded} for the input alternatives including `Agrees.Encoded` and `Refused.Encoded`
 * @category models
 */
export const SyncFinding = S.TaggedUnion({
  Agrees: {
    command,
    checked: S.Int.pipe(S.annotateKey({ description: "How many places were compared" }))
  },
  Refused: {
    command,
    places: S.Int.pipe(S.annotateKey({ description: "How many places differ" })),
    problems: S.Int.pipe(S.annotateKey({ description: "How many problems the command cannot repair" })),
    repair: S.String.pipe(S.annotateKey({ description: "The command that writes the places that differ" }))
  },
  Differs: place,
  Wrote: {
    command,
    places: S.Int.pipe(S.annotateKey({ description: "How many places were rewritten" })),
    files: S.Int.pipe(S.annotateKey({ description: "In how many files" }))
  },
  Written: place,
  WouldWrite: {
    command,
    places: S.Int.pipe(S.annotateKey({ description: "How many places would be rewritten" })),
    files: S.Int.pipe(S.annotateKey({ description: "In how many files" }))
  },
  Pending: place,
  Installed: { command },
  InstallFailed: {
    command,
    output: S.String.pipe(S.annotateKey({ description: "What bun said, its last lines" }))
  },
  Unrepaired: {
    file: S.String.pipe(S.annotateKey({ description: "The file the problem is in" })),
    message: S.String.pipe(S.annotateKey({ description: "What is wrong and what a person does about it" }))
  }
}).pipe(
  $I.annotate("SyncFinding", { description: "What a sync command found, wrote or would write" }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    syncSentence: schema.match({
      Agrees: ({ command: name, checked }) =>
        out(
          `${name} OK  ${plural(checked, "place agrees with what it is", "places agree with what they are")} derived from`
        ),
      Refused: ({ command: name, places, problems, repair }) => {
        const differing = `${plural(places, "place differs from what it is", "places differ from what they are")} derived from (\`${repair}\` writes ${places === 1 ? "it" : "them"})`
        const needing = `${plural(problems, "problem needs", "problems need")} a person, and no command repairs ${problems === 1 ? "it" : "them"}`
        return err(
          `${name} FAIL  ${places > 0 && problems > 0 ? `${differing}; ${needing}` : places > 0 ? differing : needing}`
        )
      },
      Differs: (at) => err(`${placed(at)}: found ${at.found}, expected ${at.expected}`),
      Wrote: ({ command: name, places, files }) =>
        out(`${name}  wrote ${plural(places, "place", "places")} in ${plural(files, "file", "files")}`),
      Written: (at) => out(`${placed(at)}: ${at.found} -> ${at.expected}`),
      WouldWrite: ({ command: name, places, files }) =>
        out(`${name}  would write ${plural(places, "place", "places")} in ${plural(files, "file", "files")} (dry run)`),
      Pending: (at) => out(`${placed(at)}: ${at.found} -> ${at.expected}`),
      Installed: ({ command: name }) =>
        out(`${name}  a package.json changed, so bun install ran: bun.lock follows what the package.json files say`),
      InstallFailed: ({ command: name, output }) =>
        err(
          `${name} FAIL  a package.json changed and bun install did not finish, so bun.lock may not follow it: run \`bun install\` and commit bun.lock with the change. bun said:\n${output}`
        ),
      Unrepaired: ({ file, message }) => err(`  ${file}: ${message}`)
    })
  }))
)

export type SyncFinding = typeof SyncFinding.Type

export declare namespace SyncFinding {
  /**
   * Narrows `SyncFinding` to records whose `_tag` is `"Agrees"`.
   *
   * @category models
   */
  export type Agrees = Extract<SyncFinding, { readonly _tag: "Agrees" }>
  /**
   * The wire representation of the `Agrees` case of `SyncFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Agrees {
    /**
     * The `Agrees` case of `SyncFinding` in its serialized form, with `command`, `checked`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Agrees"
      readonly command: string
      readonly checked: number
    }
  }
  /**
   * Narrows `SyncFinding` to records whose `_tag` is `"Refused"`.
   *
   * @category models
   */
  export type Refused = Extract<SyncFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `SyncFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `SyncFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
      readonly command: string
      readonly places: number
      readonly problems: number
      readonly repair: string
    }
  }
  /**
   * Narrows `SyncFinding` to records whose `_tag` is `"Differs"`.
   *
   * @category models
   */
  export type Differs = Extract<SyncFinding, { readonly _tag: "Differs" }>
  /**
   * The wire representation of the `Differs` case of `SyncFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Differs {
    /**
     * The `Differs` case of `SyncFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Differs"
      readonly file: string
      readonly line: number
      readonly what: string
      readonly found: string
      readonly expected: string
    }
  }
  /**
   * Narrows `SyncFinding` to records whose `_tag` is `"Wrote"`.
   *
   * @category models
   */
  export type Wrote = Extract<SyncFinding, { readonly _tag: "Wrote" }>
  /**
   * The wire representation of the `Wrote` case of `SyncFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Wrote {
    /**
     * The `Wrote` case of `SyncFinding` in its serialized form, with `command`, `places`, `files`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Wrote"
      readonly command: string
      readonly places: number
      readonly files: number
    }
  }
  /**
   * Narrows `SyncFinding` to records whose `_tag` is `"Written"`.
   *
   * @category models
   */
  export type Written = Extract<SyncFinding, { readonly _tag: "Written" }>
  /**
   * The wire representation of the `Written` case of `SyncFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Written {
    /**
     * The `Written` case of `SyncFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Written"
      readonly file: string
      readonly line: number
      readonly what: string
      readonly found: string
      readonly expected: string
    }
  }
  /**
   * Narrows `SyncFinding` to records whose `_tag` is `"WouldWrite"`.
   *
   * @category models
   */
  export type WouldWrite = Extract<SyncFinding, { readonly _tag: "WouldWrite" }>
  /**
   * The wire representation of the `WouldWrite` case of `SyncFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace WouldWrite {
    /**
     * The `WouldWrite` case of `SyncFinding` in its serialized form, with `command`, `places`, `files`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "WouldWrite"
      readonly command: string
      readonly places: number
      readonly files: number
    }
  }
  /**
   * Narrows `SyncFinding` to records whose `_tag` is `"Pending"`.
   *
   * @category models
   */
  export type Pending = Extract<SyncFinding, { readonly _tag: "Pending" }>
  /**
   * The wire representation of the `Pending` case of `SyncFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Pending {
    /**
     * The `Pending` case of `SyncFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Pending"
      readonly file: string
      readonly line: number
      readonly what: string
      readonly found: string
      readonly expected: string
    }
  }
  /**
   * Narrows `SyncFinding` to records whose `_tag` is `"Installed"`. Read the decoded payload from `command`.
   *
   * @category models
   */
  export type Installed = Extract<SyncFinding, { readonly _tag: "Installed" }>
  /**
   * The wire representation of the `Installed` case of `SyncFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Installed {
    /**
     * The `Installed` case of `SyncFinding` in its serialized form, with `command`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Installed"
      readonly command: string
    }
  }
  /**
   * Narrows `SyncFinding` to records whose `_tag` is `"InstallFailed"`.
   *
   * @category models
   */
  export type InstallFailed = Extract<SyncFinding, { readonly _tag: "InstallFailed" }>
  /**
   * The wire representation of the `InstallFailed` case of `SyncFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace InstallFailed {
    /**
     * The `InstallFailed` case of `SyncFinding` in its serialized form, with `command`, `output`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "InstallFailed"
      readonly command: string
      readonly output: string
    }
  }
  /**
   * Narrows `SyncFinding` to records whose `_tag` is `"Unrepaired"`.
   *
   * @category models
   */
  export type Unrepaired = Extract<SyncFinding, { readonly _tag: "Unrepaired" }>
  /**
   * The wire representation of the `Unrepaired` case of `SyncFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unrepaired {
    /**
     * The `Unrepaired` case of `SyncFinding` in its serialized form, with `file`, `message`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unrepaired"
      readonly file: string
      readonly message: string
    }
  }
  /**
   * The encoded form accepted by the `SyncFinding` schema.
   *
   * @see {@link SyncFinding} for the schema that distinguishes the cases including `Agrees.Encoded` and `Refused.Encoded`
   * @category models
   */
  export type Encoded =
    | Agrees.Encoded
    | Refused.Encoded
    | Differs.Encoded
    | Wrote.Encoded
    | Written.Encoded
    | WouldWrite.Encoded
    | Pending.Encoded
    | Installed.Encoded
    | InstallFailed.Encoded
    | Unrepaired.Encoded
}

const placed = (at: { readonly file: string; readonly line: number; readonly what: string }) =>
  `  ${at.file}:${at.line}  ${at.what}`
const fromTheEnd = Order.mapInput(Order.flip(Order.Number), (drift: Drift) => drift.start)
const byPlace = Order.combine(
  Order.mapInput(Order.String, (drift: Drift) => drift.file),
  Order.mapInput(Order.Number, (drift: Drift) => drift.start)
)

/**
 * A file's text with its places repaired. Two repairs of the same stretch count once; the last place in the file is
 * written first, so an earlier offset still points where it did.
 *
 * @category combinators
 */
export const repaired =
  (drifts: ReadonlyArray<Drift>) =>
  (text: string): string =>
    A.reduce(
      A.sort(
        A.dedupeWith(drifts, (a, b) => a.start === b.start && a.end === b.end),
        fromTheEnd
      ),
      text,
      (current, drift) => `${Str.slice(0, drift.start)(current)}${drift.text}${Str.slice(drift.end)(current)}`
    )

/**
 * Carries a plan out in its mode and says what happened: `Check` names each place and fails, `Write` rewrites each
 * file once, `DryRun` lists what `Write` would do. A problem is said and fails the command in every mode, since no
 * mode repairs it.
 *
 * @category programs
 */
export const settle: {
  /**
   * Data-last. Retaining an unrepaired problem in a dry run.
   *
   * **Example** (Retaining an unrepaired problem in a dry run)
   *
   * ```ts
   * import { settle } from "./Sync.schema.ts"
   * import * as Effect from "effect/Effect"
   * import { Plan, Problem } from "./Sync.schema.ts"
   * import { inTree } from "../test/support/tree.ts"
   *
   * const plan = Plan.make({ checked: 1, problems: [Problem.make({ file: "items.json", message: "Missing name" })] })
   * const report = settle({ mode: "DryRun", command: "sync", repair: "add a name" })(plan)
   * const findings = await Effect.runPromise(inTree({}, report))
   * findings[1]?._tag // => "Unrepaired"
   * ```
   */
  (options: {
    readonly command: string
    readonly repair: string
    readonly mode: Mode
  }): (self: Plan) => Effect.Effect<ReadonlyArray<SyncFinding>, RepoError, Repo>
  /**
   * Data-first. Reporting agreement when every place matches.
   *
   * **Example** (Reporting agreement when every place matches)
   *
   * ```ts
   * import { settle } from "./Sync.schema.ts"
   * import * as Effect from "effect/Effect"
   * import { Plan } from "./Sync.schema.ts"
   * import { inTree } from "../test/support/tree.ts"
   *
   * const plan = Plan.make({ checked: 3 })
   * const report = settle(plan, { mode: "Check", command: "sync", repair: "edit the source" })
   * const findings = await Effect.runPromise(inTree({}, report))
   * findings[0]?._tag // => "Agrees"
   * ```
   */
  (
    self: Plan,
    options: { readonly command: string; readonly repair: string; readonly mode: Mode }
  ): Effect.Effect<ReadonlyArray<SyncFinding>, RepoError, Repo>
} = dual(
  2,
  Effect.fn("Sync.settle")(function* (
    plan: Plan,
    options: { readonly command: string; readonly repair: string; readonly mode: Mode }
  ): Effect.fn.Return<ReadonlyArray<SyncFinding>, RepoError, Repo> {
    const repo = yield* Repo
    const drifts = A.sort(plan.drifts, byPlace)
    const files = R.toEntries(A.groupBy(drifts, (drift) => drift.file))
    const unrepaired = A.map(plan.problems, (problem): SyncFinding =>
      SyncFinding.cases.Unrepaired.make({ file: problem.file, message: problem.message })
    )
    const refusal = SyncFinding.cases.Refused.make({
      command: options.command,
      places: Mode.is.Check(options.mode) ? drifts.length : 0,
      problems: unrepaired.length,
      repair: options.repair
    })
    const at = (drift: Drift) => ({
      file: drift.file,
      line: drift.line,
      what: drift.what,
      found: drift.found,
      expected: drift.expected
    })

    const agrees = A.isReadonlyArrayEmpty(drifts) && A.isReadonlyArrayEmpty(unrepaired)
    /** What a run that writes, or would write, says: the summary, each place, then what it could not repair. */
    const outcome = (said: {
      readonly summary: SyncFinding
      readonly place: (drift: Drift) => SyncFinding
    }): ReadonlyArray<SyncFinding> =>
      A.flatten<ReadonlyArray<ReadonlyArray<SyncFinding>>>([
        agrees
          ? [SyncFinding.cases.Agrees.make({ command: options.command, checked: plan.checked })]
          : A.isReadonlyArrayEmpty(drifts)
            ? []
            : [said.summary],
        A.map(drifts, said.place),
        A.isReadonlyArrayEmpty(unrepaired) ? [] : [refusal],
        unrepaired
      ])
    const counted = { command: options.command, places: drifts.length, files: files.length }

    return yield* Mode.match(options.mode, {
      Check: () =>
        Effect.succeed(
          agrees
            ? A.of<SyncFinding>(SyncFinding.cases.Agrees.make({ command: options.command, checked: plan.checked }))
            : A.flatten<ReadonlyArray<ReadonlyArray<SyncFinding>>>([
                [refusal],
                A.map(drifts, (drift) => SyncFinding.cases.Differs.make(at(drift))),
                unrepaired
              ])
        ),
      Write: () =>
        Effect.as(
          Effect.forEach(
            files,
            Effect.fnUntraced(function* ([file, own]): Effect.fn.Return<void, RepoError> {
              const absolute = repo.join(repo.root, file)
              const text = yield* repo.text(absolute)
              yield* repo.write(absolute, repaired(own)(text))
            }),
            { concurrency: 1, discard: true }
          ),
          outcome({
            summary: SyncFinding.cases.Wrote.make(counted),
            place: (drift) => SyncFinding.cases.Written.make(at(drift))
          })
        ),
      DryRun: () =>
        Effect.succeed(
          outcome({
            summary: SyncFinding.cases.WouldWrite.make(counted),
            place: (drift) => SyncFinding.cases.Pending.make(at(drift))
          })
        )
    })
  })
)
