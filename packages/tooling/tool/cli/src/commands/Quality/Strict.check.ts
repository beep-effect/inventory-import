/**
 * The recorded exceptions of a package with its own profile, held to account: today `@inventory/ui` alone, for its
 * vendored components (stage D). Run from the package's folder with its ceiling file.
 *
 * **Details**
 *
 * 1. The package's Effect plugin options (its `tsconfig.base.json`) must equal the root's (`tsconfig.base.json`,
 *    copied from beep-effect) everywhere but `overrides`: `plugins` replaces the inherited list whole, so a drift
 *    would be silent otherwise.
 * 2. Stage C once turned four style rules off for own code, until its findings were fixed and its override removed; a
 *    ceiling file still names them, at 0, so an override that comes back is counted. Findings are counted here with
 *    such an override taken out, in the files under the ceiling file's `own` folders and outside its `vendored` ones
 *    (stage D), and the count must equal its `ceiling`: above it fails (new findings), below it fails too until the
 *    ceiling is lowered to the new count, so the recorded number only ever falls and stays true. `quality ceilings`
 *    keeps the packages' sum.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import { RepoError, Unencodable } from "../../Cli.errors.ts"
import { StrictCeiling } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { jsoncOf } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { Seconds, stopwatch } from "../../internal/time.ts"

/**
 * One finding of the Effect diagnostics: where, and which rule
 *
 * **Details**
 *
 * The file path is absolute, and the line and column count from 1. `Finding.equivalence` compares two findings field by field.
 *
 * @see {@link Finding.Encoded} for fields such as `file` and `line`
 * @category models
 */
export class Finding extends S.Class<Finding, { readonly brand: unique symbol }>($I.id("Finding"))(
  {
    file: S.String.pipe(S.annotateKey({ description: "The file, absolute" })),
    line: S.Finite.pipe(S.annotateKey({ description: "The line, from 1" })),
    column: S.Finite.pipe(S.annotateKey({ description: "The column, from 1" })),
    name: S.String.pipe(S.annotateKey({ description: "The rule that fired" }))
  },
  { description: "One finding of the Effect diagnostics: where, and which rule" }
) {
  static readonly equivalence = S.toEquivalence(Finding)
}
export declare namespace Finding {
  /**
   * `Finding` on the wire.
   *
   * @see {@link Finding} for the schema that checks fields such as `file` and `line`
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly line: number
    readonly column: number
    readonly name: string
  }
}

/**
 * The style findings counted against the ceiling, or a refusal
 *
 * **Details**
 *
 * What `quality strict` finds: the ledger's counts by rule with where each finding is, and the total against the
 * ceiling; or a refusal.
 *
 * @see {@link StrictFinding.Encoded} for the input alternatives including `NoPlugin.Encoded` and `Drift.Encoded`
 * @category models
 */
export const StrictFinding = S.TaggedUnion({
  NoPlugin: {},
  Drift: {},
  NoCeilingFile: {},
  Ledger: {
    rules: S.Array(S.String).pipe(S.annotateKey({ description: "The rules that are counted" })),
    own: S.Array(S.String).pipe(S.annotateKey({ description: "The folders that are the package's own code" }))
  },
  RuleCount: {
    rule: S.String.pipe(S.annotateKey({ description: "The rule" })),
    count: S.Int.pipe(S.annotateKey({ description: "How many findings it has in own code" }))
  },
  At: {
    file: S.String.pipe(S.annotateKey({ description: "The file, from the package" })),
    line: S.Finite.pipe(S.annotateKey({ description: "The line, from 1" })),
    column: S.Finite.pipe(S.annotateKey({ description: "The column, from 1" }))
  },
  More: { count: S.Int.pipe(S.annotateKey({ description: "How many findings of the rule are not listed" })) },
  Total: {
    total: S.Int.pipe(S.annotateKey({ description: "Every counted finding" })),
    ceiling: S.Int.pipe(S.annotateKey({ description: "The recorded ceiling" })),
    seconds: Seconds.pipe(S.annotateKey({ description: "How long the count took, in seconds" }))
  },
  Above: { by: S.Int.pipe(S.annotateKey({ description: "How many findings are above the ceiling" })) },
  Below: {
    total: S.Int.pipe(S.annotateKey({ description: "The count, now below the ceiling" })),
    ceilingFile: S.String.pipe(S.annotateKey({ description: "The ceiling file to lower" }))
  }
}).pipe(
  $I.annotate("StrictFinding", { description: "The style findings counted against the ceiling, or a refusal" }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    strictSentence: schema.match({
      NoPlugin: () => fail("no @effect/language-service plugin in tsconfig.base.json"),
      Drift: () =>
        fail("the package's plugin options differ from the root's outside `overrides`: copy the root's block again"),
      NoCeilingFile: () => fail("name the ceiling file: beep-cli quality strict strict-ceiling.json"),
      Ledger: ({ rules, own }) => out(`Stage C ledger: ${A.join(rules, ", ")} in own code (${A.join(own, ", ")}).`),
      RuleCount: ({ rule, count }) => out(`  ${rule}: ${count}`),
      At: ({ file, line, column }) => out(`    ${file}:${line}:${column}`),
      More: ({ count }) => out(`    and ${count} more (--all lists them)`),
      Total: ({ total, ceiling, seconds }) =>
        out(`Total: ${total}, ceiling ${ceiling} (${seconds.pipe(Duration.toSeconds, Num.round(1)).toFixed(1)} s).`),
      Above: ({ by }) => fail(`${by} new finding(s) above the ceiling: write them the Effect way`),
      Below: ({ total, ceilingFile }) => fail(`the count fell to ${total}: set "ceiling" to ${total} in ${ceilingFile}`)
    })
  }))
)

export type StrictFinding = typeof StrictFinding.Type
export declare namespace StrictFinding {
  /**
   * Narrows `StrictFinding` to records whose `_tag` is `"NoPlugin"`.
   *
   * @category models
   */
  export type NoPlugin = Extract<StrictFinding, { readonly _tag: "NoPlugin" }>
  /**
   * The wire representation of the `NoPlugin` case of `StrictFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoPlugin {
    /**
     * The `NoPlugin` case of `StrictFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoPlugin"
    }
  }
  /**
   * Narrows `StrictFinding` to records whose `_tag` is `"Drift"`.
   *
   * @category models
   */
  export type Drift = Extract<StrictFinding, { readonly _tag: "Drift" }>
  /**
   * The wire representation of the `Drift` case of `StrictFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Drift {
    /**
     * The `Drift` case of `StrictFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Drift"
    }
  }
  /**
   * Narrows `StrictFinding` to records whose `_tag` is `"NoCeilingFile"`.
   *
   * @category models
   */
  export type NoCeilingFile = Extract<StrictFinding, { readonly _tag: "NoCeilingFile" }>
  /**
   * The wire representation of the `NoCeilingFile` case of `StrictFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoCeilingFile {
    /**
     * The `NoCeilingFile` case of `StrictFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoCeilingFile"
    }
  }
  /**
   * Narrows `StrictFinding` to records whose `_tag` is `"Ledger"`.
   *
   * @category models
   */
  export type Ledger = Extract<StrictFinding, { readonly _tag: "Ledger" }>
  /**
   * The wire representation of the `Ledger` case of `StrictFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Ledger {
    /**
     * The `Ledger` case of `StrictFinding` in its serialized form, with `rules`, `own`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Ledger"
      readonly rules: ReadonlyArray<string>
      readonly own: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `StrictFinding` to records whose `_tag` is `"RuleCount"`.
   *
   * @category models
   */
  export type RuleCount = Extract<StrictFinding, { readonly _tag: "RuleCount" }>
  /**
   * The wire representation of the `RuleCount` case of `StrictFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace RuleCount {
    /**
     * The `RuleCount` case of `StrictFinding` in its serialized form, with `rule`, `count`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "RuleCount"
      readonly rule: string
      readonly count: number
    }
  }
  /**
   * Narrows `StrictFinding` to records whose `_tag` is `"At"`.
   *
   * @category models
   */
  export type At = Extract<StrictFinding, { readonly _tag: "At" }>
  /**
   * The wire representation of the `At` case of `StrictFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace At {
    /**
     * The `At` case of `StrictFinding` in its serialized form, with `file`, `line`, `column`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "At"
      readonly file: string
      readonly line: number
      readonly column: number
    }
  }
  /**
   * Narrows `StrictFinding` to records whose `_tag` is `"More"`. Read the decoded payload from `count`.
   *
   * @category models
   */
  export type More = Extract<StrictFinding, { readonly _tag: "More" }>
  /**
   * The wire representation of the `More` case of `StrictFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace More {
    /**
     * The `More` case of `StrictFinding` in its serialized form, with `count`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "More"
      readonly count: number
    }
  }
  /**
   * Narrows `StrictFinding` to records whose `_tag` is `"Total"`.
   *
   * @category models
   */
  export type Total = Extract<StrictFinding, { readonly _tag: "Total" }>
  /**
   * The wire representation of the `Total` case of `StrictFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Total {
    /**
     * The `Total` case of `StrictFinding` in its serialized form, with `total`, `ceiling`, `seconds`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Total"
      readonly total: number
      readonly ceiling: number
      readonly seconds: number
    }
  }
  /**
   * Narrows `StrictFinding` to records whose `_tag` is `"Above"`. Read the decoded payload from `by`.
   *
   * @category models
   */
  export type Above = Extract<StrictFinding, { readonly _tag: "Above" }>
  /**
   * The wire representation of the `Above` case of `StrictFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Above {
    /**
     * The `Above` case of `StrictFinding` in its serialized form, with `by`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Above"
      readonly by: number
    }
  }
  /**
   * Narrows `StrictFinding` to records whose `_tag` is `"Below"`.
   *
   * @category models
   */
  export type Below = Extract<StrictFinding, { readonly _tag: "Below" }>
  /**
   * The wire representation of the `Below` case of `StrictFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Below {
    /**
     * The `Below` case of `StrictFinding` in its serialized form, with `total`, `ceilingFile`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Below"
      readonly total: number
      readonly ceilingFile: string
    }
  }
  /**
   * The encoded form accepted by the `StrictFinding` schema.
   *
   * @see {@link StrictFinding} for the schema that distinguishes the cases including `NoPlugin.Encoded` and `Drift.Encoded`
   * @category models
   */
  export type Encoded =
    | NoPlugin.Encoded
    | Drift.Encoded
    | NoCeilingFile.Encoded
    | Ledger.Encoded
    | RuleCount.Encoded
    | At.Encoded
    | More.Encoded
    | Total.Encoded
    | Above.Encoded
    | Below.Encoded
}

const fail = (message: string): Line => err(`check:strict FAIL  ${message}`)

class Diagnostics extends S.Opaque<Diagnostics, { readonly brand: unique symbol }>()(
  S.Struct({
    diagnostics: S.Array(Finding).pipe(S.annotateKey({ description: "Every finding in the project" }))
  }).pipe($I.annotate("Diagnostics", { description: "The type-checker's diagnostics report" }))
) {
  static readonly FromJson = S.fromJsonString(Diagnostics).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )
}

/** At most this many characters of a tool's standard error go into a refusal. */
const stderrShown = 500

/** What a tool said on standard error, trimmed and cut short, as a clause: nothing when it said nothing. */
const saidOnError = (stderr: string): string => {
  const said = Str.trim(stderr)
  if (Str.isEmpty(said)) return ""
  return Str.length(said) > stderrShown ? `: ${Str.slice(0, stderrShown)(said)}...` : `: ${said}`
}

const byCountThenName = Order.combine(
  Order.mapInput(Order.flip(Order.Number), (entry: readonly [string, ReadonlyArray<Finding>]) => entry[1].length),
  Order.mapInput(Order.String, (entry: readonly [string, ReadonlyArray<Finding>]) => entry[0])
)

/**
 * Findings grouped by rule, most first, each finding once even when two projects include its file.
 *
 * @category getters
 */
export const groupFindings = (findings: ReadonlyArray<Finding>) => {
  const once = A.dedupeWith(findings, Finding.equivalence)
  return { total: once.length, rules: A.sort(R.toEntries(A.groupBy(once, (finding) => finding.name)), byCountThenName) }
}

const field: {
  (key: string): (value: unknown) => unknown
  (value: unknown, key: string): unknown
} = dual(2, (value: unknown, key: string): unknown => (P.hasProperty(value, key) ? value[key] : undefined))
const record = (value: unknown): Record<string, unknown> =>
  P.isObject(value) ? { ...value } : R.empty<string, unknown>()
const list = (value: unknown): ReadonlyArray<unknown> => (A.isArray(value) ? value : [])

class StrictProject extends S.Opaque<StrictProject, { readonly brand: unique symbol }>()(
  S.Struct({
    plugin: S.Option(S.Record(S.String, S.Unknown)).pipe(
      S.annotateKey({ description: "The complete local Effect plugin settings, if present" })
    ),
    parent: S.Option(S.String).pipe(S.annotateKey({ description: "The parent config, when named by a string" }))
  }).pipe($I.annotate("StrictProject", { description: "The plugin and inheritance read from a tsconfig" }))
) {}

const StrictProjectJson = jsoncOf(
  S.Unknown.pipe(
    S.decodeTo(
      StrictProject,
      SchemaTransformation.transform({
        decode: (config) => ({
          plugin: A.findFirst(
            A.filter(list(field(field(config, "compilerOptions"), "plugins")), P.isObject),
            (plugin) => plugin["name"] === "@effect/language-service"
          ),
          parent: O.liftPredicate(field(config, "extends"), P.isString)
        }),
        encode: identity
      })
    )
  )
).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

type PluginWithoutLedger = { readonly overrides: ReadonlyArray<unknown> }

/** The plugin options with the stage C override (the one that turns the ledgered rules off) taken out. */
const withoutLedger: {
  (rules: ReadonlyArray<string>): (plugin: Record<string, unknown>) => PluginWithoutLedger
  (plugin: Record<string, unknown>, rules: ReadonlyArray<string>): PluginWithoutLedger
} = dual(2, (plugin: Record<string, unknown>, rules: ReadonlyArray<string>): PluginWithoutLedger => {
  const ledgered = (override: unknown): boolean => {
    const severity = record(field(field(override, "options"), "diagnosticSeverity"))
    return R.size(severity) === rules.length && A.every(rules, (rule) => severity[rule] === "off")
  }
  return { ...plugin, overrides: A.filter(list(plugin["overrides"]), (override) => !ledgered(override)) }
})

/** Reports the ledger, findings and difference from the ceiling. */
const strictSummary = ({
  drift,
  ledger,
  perRule,
  total,
  seconds,
  ceilingFile
}: {
  readonly drift: ReadonlyArray<StrictFinding>
  readonly ledger: StrictCeiling
  readonly perRule: ReadonlyArray<StrictFinding>
  readonly total: number
  readonly seconds: Duration.Duration
  readonly ceilingFile: string
}): ReadonlyArray<StrictFinding> =>
  A.flatten<ReadonlyArray<ReadonlyArray<StrictFinding>>>([
    drift,
    [StrictFinding.cases.Ledger.make({ rules: ledger.rules, own: ledger.own })],
    perRule,
    [StrictFinding.cases.Total.make({ total, ceiling: ledger.ceiling, seconds })],
    total > ledger.ceiling ? [StrictFinding.cases.Above.make({ by: total - ledger.ceiling })] : [],
    total < ledger.ceiling ? [StrictFinding.cases.Below.make({ total, ceilingFile })] : []
  ])

/**
 * Checks the package in the folder the command was started in. `ceilingFile` is its ceiling file; `all` lists every
 * finding instead of the first three of each rule.
 *
 * @category programs
 */
export const strict: {
  /**
   * Data-last. Requesting a ceiling for a configured plugin.
   *
   * **Example** (Requesting a ceiling for a configured plugin)
   *
   * ```ts
   * import { strict } from "./Strict.check.ts"
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { inTree } from "../../../test/support/tree.ts"
   *
   * const findings = await Effect.runPromise(inTree({"tsconfig.base.json": '{"compilerOptions":{"plugins":[{"name":"@effect/language-service"}]}}'}, strict(false)(O.none())))
   * findings[0]?._tag // => "NoCeilingFile"
   * ```
   */
  (all: boolean): (ceilingFile: O.Option<string>) => Effect.Effect<ReadonlyArray<StrictFinding>, RepoError, Repo>
  /**
   * Data-first. Reporting a configuration without the Effect plugin.
   *
   * **Example** (Reporting a configuration without the Effect plugin)
   *
   * ```ts
   * import { strict } from "./Strict.check.ts"
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { inTree } from "../../../test/support/tree.ts"
   *
   * const findings = await Effect.runPromise(inTree({"tsconfig.base.json":"{}"}, strict(O.none(), false)))
   * findings[0]?._tag // => "NoPlugin"
   * ```
   */
  (ceilingFile: O.Option<string>, all: boolean): Effect.Effect<ReadonlyArray<StrictFinding>, RepoError, Repo>
} = dual(
  2,
  Effect.fn("Strict.strict")(function* (
    ceilingFile: O.Option<string>,
    all: boolean
  ): Effect.fn.Return<ReadonlyArray<StrictFinding>, RepoError, Repo> {
    const repo = yield* Repo
    const elapsed = yield* stopwatch

    /**
     * The plugin options a project resolves to: its own, or the first found up its `extends` chain. `seen` holds the
     * configs already read on this chain, so a chain that comes back to one is refused instead of read forever.
     */
    const pluginUp: (chain: {
      readonly tsconfig: string
      readonly seen: HashSet.HashSet<string>
    }) => Effect.Effect<O.Option<Record<string, unknown>>, RepoError> = Effect.fn("Strict.pluginOf")(function* ({
      tsconfig,
      seen
    }: {
      readonly tsconfig: string
      readonly seen: HashSet.HashSet<string>
    }): Effect.fn.Return<O.Option<Record<string, unknown>>, RepoError> {
      if (HashSet.has(seen, tsconfig)) {
        return yield* RepoError.make({
          path: tsconfig,
          message: `${tsconfig} extends itself, directly or through another tsconfig: break the cycle in its "extends"`
        })
      }
      const text = yield* repo.text(tsconfig)
      const config = yield* StrictProjectJson.decodeEffect(text).pipe(
        Effect.mapError((cause) =>
          RepoError.make({ path: tsconfig, message: `${tsconfig} is not what was expected: ${cause.message}` })
        )
      )
      if (O.isSome(config.plugin)) return config.plugin
      if (O.isNone(config.parent)) return O.none()
      return yield* pluginUp({
        tsconfig: repo.resolve(repo.dirname(tsconfig), config.parent.value),
        seen: HashSet.add(seen, tsconfig)
      })
    })
    const pluginOf = (tsconfig: string) => pluginUp({ tsconfig, seen: HashSet.empty() })

    const own = yield* pluginOf(repo.join(repo.cwd, "tsconfig.base.json"))
    const root = yield* pluginOf(repo.join(repo.root, "tsconfig.base.json"))
    if (O.isNone(own) || O.isNone(root)) {
      return A.of<StrictFinding>(StrictFinding.cases.NoPlugin.make({}))
    }
    const ownText = yield* UnknownValue.FromJson.encodeEffect({ ...own.value, overrides: [] }).pipe(
      Effect.catchTag("SchemaError", () =>
        Effect.die(Unencodable.make({ message: "this package's Effect plugin options did not encode" }))
      )
    )
    const rootText = yield* UnknownValue.FromJson.encodeEffect({ ...root.value, overrides: [] }).pipe(
      Effect.catchTag("SchemaError", () =>
        Effect.die(Unencodable.make({ message: "the root's Effect plugin options did not encode" }))
      )
    )
    const drift =
      ownText === rootText ? A.empty<StrictFinding>() : A.of<StrictFinding>(StrictFinding.cases.Drift.make({}))

    if (O.isNone(ceilingFile))
      return A.append<StrictFinding, StrictFinding>(drift, StrictFinding.cases.NoCeilingFile.make({}))
    const ledger = yield* repo.json(StrictCeiling)(repo.join(repo.cwd, ceilingFile.value))
    const tsgo = repo.join(repo.root, "node_modules", "@effect/tsgo/dist/effect-tsgo.cjs")
    if (!(yield* repo.exists(tsgo))) {
      return yield* RepoError.make({
        path: tsgo,
        message: "@effect/tsgo/dist/effect-tsgo.cjs is not installed: run `bun install` at the repository root."
      })
    }
    const lspconfig = yield* UnknownValue.FromJson.encodeEffect(withoutLedger(own.value, ledger.rules)).pipe(
      Effect.catchTag("SchemaError", () =>
        Effect.die(Unencodable.make({ message: "the language server's options did not encode" }))
      )
    )
    // The command exits 1 when it finds an error; its report is still on standard output.
    const answer = yield* repo.run("node", [
      tsgo,
      "diagnostics",
      "--project",
      repo.join(repo.cwd, ledger.project),
      "--format",
      "json",
      "--lspconfig",
      lspconfig
    ])
    // A clean project still prints a report with no diagnostics: no report at all means the tool could not check.
    if (Str.isEmpty(Str.trim(answer.stdout))) {
      return yield* RepoError.make({
        path: tsgo,
        message: `the diagnostics tool printed no report (exit ${answer.code})${saidOnError(answer.stderr)}, so the findings are not known: fix what it says and run it again`
      })
    }
    const report = yield* Diagnostics.FromJson.decodeEffect(answer.stdout).pipe(
      Effect.mapError((cause) =>
        RepoError.make({ path: tsgo, message: `the diagnostics report could not be read: ${cause.message}` })
      )
    )
    const inOwn = (finding: Finding): boolean => {
      const path = repo.relative(finding.file, repo.cwd)
      return (
        A.some(ledger.own, (dir) => Str.startsWith(dir)(path)) &&
        !A.some(ledger.vendored, (dir) => Str.startsWith(dir)(path))
      )
    }
    const { total, rules } = groupFindings(
      A.filter(report.diagnostics, (finding) => inOwn(finding) && A.contains(ledger.rules, finding.name))
    )
    const perRule = A.flatMap(rules, ([rule, found]): ReadonlyArray<StrictFinding> => {
      const shown = all ? found : A.take(found, 3)
      return A.flatten<ReadonlyArray<ReadonlyArray<StrictFinding>>>([
        [StrictFinding.cases.RuleCount.make({ rule, count: found.length })],
        A.map(shown, (finding) =>
          StrictFinding.cases.At.make({
            file: repo.relative(finding.file, repo.cwd),
            line: finding.line,
            column: finding.column
          })
        ),
        found.length > shown.length ? [StrictFinding.cases.More.make({ count: found.length - shown.length })] : []
      ])
    })
    const seconds = yield* elapsed
    return strictSummary({ drift, ledger, perRule, total, seconds, ceilingFile: ceilingFile.value })
  })
)
