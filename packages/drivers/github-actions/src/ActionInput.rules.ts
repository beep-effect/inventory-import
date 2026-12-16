/**
 * Action inputs, read as `Config` values.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import type * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import type * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { UnknownValue } from "@beep/schema/Wire"

import { $I } from "./internal/identity.ts"

// A JSON list input's decoded form: strings only.
const StringList = S.Array(S.String).pipe(withStatics((schema) => ({ is: S.is(schema) })))

/** Text in upper case, as the runner spells an input's variable. */
const UpperCased = S.String.pipe(
  S.decode(SchemaTransformation.toUpperCase()),
  $I.annotate("UpperCased", { description: "Text in upper case, as the runner spells an input's variable." }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

// The runner's upper-casing of an input name, through the schema's own clean-up.
const upperCase = (text: string): string => A.join(A.getSomes([UpperCased.decodeOption(text)]), "")

// Leading and trailing whitespace off, as a workflow's indentation and line ends carry it in.
const stripSpaces = Str.replace(/^\s+|\s+$/gu, "")

/**
 * The variable name the runner publishes an input under.
 *
 * **Gotchas**
 *
 * GitHub uppercases the input name and replaces spaces with underscores, and leaves every other character, dashes
 * included, alone. So the input `sbom-config` arrives as `INPUT_SBOM-CONFIG`, not `INPUT_SBOM_CONFIG`.
 *
 * That distinction is not academic: reading `process.env["INPUT_SBOM_CONFIG"]` directly silently yields nothing.
 * Every accessor in this module goes through this function so no caller ever spells the variable name, which makes
 * that class of bug unrepresentable rather than merely documented.
 *
 * **Example** (Derive a dashed runner variable)
 *
 * ```ts
 * import { inputVariable } from "@beep/github-actions/ActionInput"
 *
 * inputVariable("sbom-config") // => "INPUT_SBOM-CONFIG"
 * ```
 *
 * @category converting
 */
export const inputVariable = (name: string): string => `INPUT_${upperCase(pipe(name, Str.replaceAll(" ", "_")))}`

const configError: {
  (actual: unknown): (message: string) => Config.ConfigError
  (message: string, actual: unknown): Config.ConfigError
} = dual(
  2,
  (message: string, actual: unknown): Config.ConfigError =>
    new Config.ConfigError(new S.SchemaError(new SchemaIssue.InvalidValue({ message }, actual)))
)

// literal-case: the YAML 1.2 core-schema boolean spellings the runner documents
const TRUE = HashSet.fromIterable<string>(["true", "True", "TRUE"])
// literal-case: the YAML 1.2 core-schema boolean spellings the runner documents
const FALSE = HashSet.fromIterable<string>(["false", "False", "FALSE"])

/**
 * Options controlling empty-value acceptance when reading action input pairs.
 *
 * **Details**
 *
 * How {@link ActionInput.pairs} treats a pair whose value is empty.
 *
 * **Example** (Reject empty pair values)
 *
 * ```ts
 * import { PairsOptions } from "@beep/github-actions/ActionInput"
 *
 * PairsOptions.make({}).requireValue // => false
 * PairsOptions.make({ requireValue: true }).requireValue // => true
 * ```
 *
 * @see {@link PairsOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PairsOptions extends S.Opaque<PairsOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    /** Reject a pair whose value is empty (`key=`); `false` by default, since an empty value is a legitimate one. */
    requireValue: S.Boolean.pipe(
      S.annotateKey({
        description: "Reject pairs with empty values; omitted means empty values are accepted."
      }),
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    )
  }).pipe(
    $I.annotate("PairsOptions", {
      description: "Options controlling empty-value acceptance when reading action input pairs."
    })
  )
) {
  static readonly is = S.is(this)
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace PairsOptions {
  /**
   * {@link PairsOptions} as it is encoded: `requireValue` may be left out.
   *
   * @see {@link PairsOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly requireValue?: boolean
  }
}

// A line with its `#` comment cut off and its edges stripped.
const stripComment = (line: string): string =>
  Str.indexOf("#")(line).pipe(
    O.match({
      onNone: () => line,
      onSome: (hash) => Str.slice(0, hash)(line)
    }),
    stripSpaces
  )

/** What one `key=value` line is read against: the input's name, whether a value is required, and the raw input. */
interface PairLine {
  readonly name: string
  readonly requireValue: boolean
  readonly raw: string
}

const pairLine =
  ({ name, raw, requireValue }: PairLine) =>
  (stripped: string): Effect.Effect<readonly [string, string], Config.ConfigError> => {
    const separator = Str.indexOf("=")(stripped)
    if (O.isNone(separator)) {
      return Effect.fail(configError(`Input "${name}" has a line that is not \`key=value\`: "${stripped}"`, raw))
    }
    const key = pipe(stripped, Str.slice(0, separator.value), stripSpaces)
    const value = pipe(stripped, Str.slice(separator.value + 1), stripSpaces)
    if (Str.isEmpty(key)) {
      return Effect.fail(configError(`Input "${name}" has a line with an empty key: "${stripped}"`, raw))
    }
    if (requireValue && Str.isEmpty(value)) {
      return Effect.fail(configError(`Input "${name}" has a line with an empty value: "${stripped}"`, raw))
    }
    return Effect.succeed(Tuple.make(key, value))
  }

// A value the runner wrote for a supplied input: present and not empty.
const isSupplied = (value: string | undefined): value is string => P.isString(value) && Str.isNonEmpty(value)

// The one string segment of a flat path, when the path is one.
const flatName = (path: ReadonlyArray<string | number>): O.Option<string> =>
  A.length(path) === 1 ? O.filter(A.get(path, 0), P.isString) : O.none()

const literals: {
  /**
   * Data-last: the allowed set first, then the input name.
   *
   * **Example** (Constrain an input in a pipe)
   *
   * ```ts
   * import * as Config from "effect/Config"
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { ActionInput } from "@beep/github-actions/ActionInput"
   *
   * const mode = pipe("mode", ActionInput.literals(["commit", "pr"]), Config.withDefault("commit"))
   * Effect.runSync(mode.pipe(Effect.provide(ActionInput.layer({ mode: "pr" })))) // => "pr"
   * ```
   */
  <const L extends readonly [string, ...Array<string>]>(allowed: L): (name: string) => Config.Config<L[number]>
  /**
   * Data-first: the input name and the allowed set in one call.
   *
   * **Example** (Constrain an input to commit or pr with a default)
   *
   * ```ts
   * import * as Config from "effect/Config"
   * import * as Effect from "effect/Effect"
   *
   * import { ActionInput } from "@beep/github-actions/ActionInput"
   *
   * const mode = ActionInput.literals("mode", ["commit", "pr"]).pipe(Config.withDefault("commit"))
   * Effect.runSync(mode.pipe(Effect.provide(ActionInput.layer({})))) // => "commit"
   * ```
   */
  <const L extends readonly [string, ...Array<string>]>(name: string, allowed: L): Config.Config<L[number]>
} = dual(2, <const L extends readonly [string, ...Array<string>]>(name: string, allowed: L): Config.Config<L[number]> =>
  Config.String(inputVariable(name)).pipe(
    Config.mapEffect((raw) =>
      A.findFirst(allowed, (member) => member === raw).pipe(
        Effect.fromOption,
        Effect.mapError(() =>
          configError(`Input "${name}" must be one of: ${A.join(allowed, " | ")} — received "${raw}"`, raw)
        )
      )
    )
  )
)

const pairs: {
  /**
   * Data-last: the options first, then the input name.
   *
   * **Example** (Read pairs in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { ActionInput } from "@beep/github-actions/ActionInput"
   *
   * const settings = pipe("settings", ActionInput.pairs({ requireValue: true }))
   * Effect.runSync(settings.pipe(Effect.provide(ActionInput.layer({ settings: "url=a" })))) // => { url: "a" }
   * ```
   */
  (options: PairsOptions.Encoded): (name: string) => Config.Config<Record<string, string>>
  /**
   * Data-first: the input name and the options in one call.
   *
   * **Example** (Split only the first equals sign)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { ActionInput } from "@beep/github-actions/ActionInput"
   *
   * const settings = ActionInput.pairs("settings", {})
   * Effect.runSync(settings.pipe(Effect.provide(ActionInput.layer({ settings: "url=a=b # comment" }))))
   * // => { url: "a=b" }
   * ```
   */
  (name: string, options: PairsOptions.Encoded): Config.Config<Record<string, string>>
} = dual(2, (name: string, options: PairsOptions.Encoded): Config.Config<Record<string, string>> => {
  const { requireValue } = PairsOptions.make(options)
  return Config.String(inputVariable(name)).pipe(
    Config.mapEffect((raw) =>
      Effect.forEach(
        A.filter(A.map(Str.split(raw, "\n"), stripComment), Str.isNonEmpty),
        pairLine({ name, requireValue, raw }),
        { concurrency: 1 }
      ).pipe(Effect.map(R.fromEntries))
    )
  )
})

const schema: {
  /**
   * Data-last: the schema first, then the input name.
   *
   * **Example** (Decode JSON in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import * as S from "effect/Schema"
   *
   * import { ActionInput } from "@beep/github-actions/ActionInput"
   *
   * const retries = pipe("retries", ActionInput.schema(S.Finite))
   * Effect.runSync(retries.pipe(Effect.provide(ActionInput.layer({ retries: "3" })))) // => 3
   * ```
   */
  <A, I>(schema: S.Codec<A, I>): (name: string) => Config.Config<A>
  /**
   * Data-first: the input name and the schema in one call.
   *
   * **Example** (Decode JSON through a schema)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   *
   * import { ActionInput } from "@beep/github-actions/ActionInput"
   *
   * const settings = ActionInput.schema("settings", S.Struct({ retries: S.Finite }))
   * Effect.runSync(settings.pipe(Effect.provide(ActionInput.layer({ settings: '{"retries":3}' }))))
   * // => { retries: 3 }
   * ```
   */
  <A, I>(name: string, schema: S.Codec<A, I>): Config.Config<A>
} = dual(2, <A, I>(name: string, codec: S.Codec<A, I>): Config.Config<A> =>
  Config.String(inputVariable(name)).pipe(
    Config.mapEffect((raw) =>
      Result.match(UnknownValue.FromJson.decodeUnknownResult(raw), {
        onFailure: () => Effect.fail(configError(`Input "${name}" is not valid JSON`, raw)),
        onSuccess: (parsed) =>
          S.decodeUnknownEffect(codec)(parsed).pipe(
            Effect.mapError(() => configError(`Input "${name}" did not satisfy its schema`, parsed))
          )
      })
    )
  )
)

/**
 * Action inputs, read as `Config` values.
 *
 * **Details**
 *
 * Inputs are never read from `process.env` directly. Every accessor names the input the way the workflow author wrote
 * it and lets this module derive the runner's variable name; see `ActionInput.variable` for why that matters.
 *
 * `lines` is the `@actions/core`-faithful newline split; `list` and `pairs` read the richer shapes workflow authors
 * write: JSON arrays, bullet lists, comments and `key=value` pairs.
 *
 * The absence contract, shared by every accessor: the runner writes `""` for an input the workflow left out, and the
 * provider reads an empty string as absent, so unset and empty are the same case, missing data, and the read fails
 * rather than yielding an empty value. `Config.withDefault` falls back for exactly that class, which makes
 * `.pipe(Config.withDefault(…))` the idiom for every optional input. What a default never swallows is a present but
 * malformed value; see {@link ActionInput.boolean}.
 *
 * **Example** (Read a boolean flag and path list)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { ActionInput } from "@beep/github-actions/ActionInput"
 *
 * const program = Effect.gen(function* () {
 *   const dryRun = yield* ActionInput.boolean("dry-run")
 *   const globs = yield* ActionInput.list("paths")
 *   return { dryRun, globs }
 * })
 * Effect.runSync(program.pipe(Effect.provide(ActionInput.layer({ "dry-run": "true", paths: "src,test" }))))
 * // => { dryRun: true, globs: ["src", "test"] }
 * ```
 *
 * @category constructors
 */
export class ActionInput {
  private constructor() {}

  /**
   * The exact environment variable the runner publishes an input under.
   *
   * **Gotchas**
   *
   * `variable("biome-version")` is `"INPUT_BIOME-VERSION"`: GitHub uppercases, replaces spaces with underscores, and
   * leaves every other character (dashes included) alone. This is the same derivation every accessor on this class
   * resolves through, exported so a test that must spell a runner variable can derive it instead of hand-writing it:
   * a hand-written `INPUT_BIOME_VERSION` reads as absent on a real runner, the default silently applies, and the
   * suite goes green against the wrong value. Prefer keying the test environment by input name (see
   * {@link ActionInput.provider}) so no variable is spelled at all.
   *
   * **Example** (Derive a runner key for tests)
   *
   * ```ts
   * import { ActionInput } from "@beep/github-actions/ActionInput"
   *
   * ActionInput.variable("biome-version") // => "INPUT_BIOME-VERSION"
   * ```
   *
   * @category converting
   */
  static readonly variable = (name: string): string => inputVariable(name)

  /**
   * A required string input.
   *
   * **Details**
   *
   * Fails as missing data when the input is absent or set to the empty string: the runner writes `""` for an
   * unsupplied input, and both the runtime's provider and {@link ActionInput.provider} read that as absent. Every
   * accessor on this class shares the rule, so an optional input needs `Config.withDefault` (or `Config.option`) at
   * the call site or the read fails outright.
   *
   * An input whose documented meaning is "set it empty to disable this" cannot be read with `Config.withDefault`.
   * Empty is classified as missing before the default is consulted, so the default substitutes and the documented
   * behavior can never happen: if `action.yml` promises `release-prefix: ""` disables retry, a `withDefault` read
   * makes that impossible. `Config.option` is the shape that distinguishes the states.
   *
   * With a non-empty default in `action.yml`, an unsupplied input yields `Some("release:")` (the manifest default, via
   * the runner), explicit `""` yields `None`, and an explicit value yields `Some(value)`. Without a manifest default,
   * an unsupplied input yields `None`: the runner still writes the variable, empty.
   *
   * Both rows matter: "the runner writes `""` for an unsupplied input" is the no-default case, and it is the manifest
   * default, when there is one, that makes the unsupplied and explicitly-empty cases distinguishable at all.
   *
   * Two consequences follow from how the runner actually behaves:
   *
   * - The runner publishes a variable for every declared input, so absent is a state a runner never produces. The
   *   `Some` branch above depends on `action.yml` declaring a non-empty default, a fact in a different file, invisible
   *   at this call site. Deleting that default does not restore a fallback; an input declaring no default arrives
   *   set-and-empty when unsupplied, silently flipping every unsupplied run to `None`. Pin the default with a test if
   *   a read depends on it.
   * - A bare test environment inverts the unsupplied case. Omitting the key in a test means genuinely absent, which no
   *   runner emits, so a test named "unsupplied" asserts the opposite of production and passes. Arrange the manifest
   *   default explicitly instead of omitting the key.
   *
   * **Example** (Distinguish a manifest default from explicit empty input)
   *
   * ```ts
   * import * as Config from "effect/Config"
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   *
   * import { ActionInput } from "@beep/github-actions/ActionInput"
   *
   * const prefix = Config.option(ActionInput.string("release-prefix"))
   * Effect.runSync(prefix.pipe(Effect.map(O.isNone), Effect.provide(ActionInput.layer({ "release-prefix": "" })))) // => true
   * ```
   *
   * @category constructors
   */
  static readonly string = (name: string): Config.Config<string> => Config.String(inputVariable(name))

  /**
   * A boolean input, per the runner's documented YAML 1.2 core schema.
   *
   * **Details**
   *
   * Absent or `""` is missing data: wrap with `Config.withDefault` for an optional flag. A present but malformed value
   * (`yes`, `on`, `1`) is a different class: it fails carrying its `actual`, deliberately, so a default does not
   * swallow it, so a malformed `dry-run` never quietly reads as `false`.
   *
   * **Example** (Read a YAML boolean)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { ActionInput } from "@beep/github-actions/ActionInput"
   *
   * const dryRun = ActionInput.boolean("dry-run")
   * Effect.runSync(dryRun.pipe(Effect.provide(ActionInput.layer({ "dry-run": "TRUE" })))) // => true
   * ```
   *
   * @category constructors
   */
  static readonly boolean = (name: string): Config.Config<boolean> =>
    Config.String(inputVariable(name)).pipe(
      Config.mapEffect((raw) => {
        const value = stripSpaces(raw)
        if (HashSet.has(TRUE, value)) {
          return Effect.succeed(true)
        }
        if (HashSet.has(FALSE, value)) {
          return Effect.succeed(false)
        }
        return Effect.fail(
          configError(
            `Input "${name}" does not meet the YAML 1.2 core schema for booleans. ` +
              "Supported: true | True | TRUE | false | False | FALSE",
            raw
          )
        )
      })
    )

  /**
   * An input that must be one of a closed set of strings, typed as their union.
   *
   * **Details**
   *
   * The match is exact: no trimming and no case folding, so `" pr"` and `"PR"` are both rejected for
   * `["commit", "pr"]`. An action manifest declares the set in `options:`-style prose and the workflow author copies a
   * value verbatim; the one thing worth tolerating there is nothing, because a tolerated near-miss is a value the
   * manifest never named. Absent or `""` is missing data (see {@link ActionInput.string}): `Config.withDefault` for an
   * optional input. A present value outside the set fails carrying its `actual`, naming the input, the value and the
   * allowed set, and is never swallowed by a default.
   *
   * Core's `Config.Literals` is the same idea over `Config.schema`; this one exists so the failure reads like every
   * other `ActionInput` failure, naming the input by its action name, not its `INPUT_` variable.
   *
   * @category constructors
   */
  static readonly literals = literals

  /**
   * An integer input.
   *
   * **Details**
   *
   * Unset and `""` both fail as missing data; for an optional input, `.pipe(Config.withDefault(n))`.
   *
   * **Example** (Read a retry count)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { ActionInput } from "@beep/github-actions/ActionInput"
   *
   * const retries = ActionInput.integer("retries")
   * Effect.runSync(retries.pipe(Effect.provide(ActionInput.layer({ retries: "3" })))) // => 3
   * ```
   *
   * @category constructors
   */
  static readonly integer = (name: string): Config.Config<number> => Config.Int(inputVariable(name))

  /**
   * A secret input, kept redacted.
   *
   * **Details**
   *
   * Unset and `""` both fail as missing data; `Config.option` is the usual shape for an optional secret, since there
   * is rarely a meaningful default to redact.
   *
   * **Example** (Keep a token redacted)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Redacted from "effect/Redacted"
   *
   * import { ActionInput } from "@beep/github-actions/ActionInput"
   *
   * const token = ActionInput.redacted("token")
   * Effect.runSync(token.pipe(Effect.map(Redacted.isRedacted), Effect.provide(ActionInput.layer({ token: "example" }))))
   * // => true
   * ```
   *
   * @category constructors
   */
  static readonly redacted = (name: string): Config.Config<Redacted.Redacted<string>> =>
    Config.Redacted(inputVariable(name))

  /**
   * A multiline input, split on newlines.
   *
   * **Details**
   *
   * The `@actions/core`-faithful shape: blank lines are dropped and each entry is trimmed, because a YAML block scalar
   * carries the workflow's own indentation.
   *
   * Absent or `""` fails as missing data (see {@link ActionInput.string}): `Config.withDefault([])` is load-bearing
   * for an optional multiline input.
   *
   * **Example** (Trim and filter multiline input)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { ActionInput } from "@beep/github-actions/ActionInput"
   *
   * const paths = ActionInput.lines("paths")
   * Effect.runSync(paths.pipe(Effect.provide(ActionInput.layer({ paths: "  src  \n\n test " }))))
   * // => ["src", "test"]
   * ```
   *
   * @category constructors
   */
  static readonly lines = (name: string): Config.Config<ReadonlyArray<string>> =>
    Config.String(inputVariable(name)).pipe(
      Config.map((raw) => pipe(Str.split(raw, "\n"), A.map(stripSpaces), A.filter(Str.isNonEmpty)))
    )

  /**
   * A list input, accepting the shapes workflow authors actually write.
   *
   * **Details**
   *
   * A JSON array (`["a","b"]`), a bullet list (`- a` or `* a`), or comma- and newline-separated values, with full-line
   * `#` comments dropped (any combination of these in the same input), so a workflow author's first guess works.
   *
   * Parsing order, applied per newline- or comma-separated item after trimming:
   *
   * 1. Comment lines are dropped first. A trimmed item whose first character is `#` is a full-line comment and is
   *    discarded entirely, before any bullet marker is considered. This means `- #tag` is a value, not a comment: the
   *    check runs on the untouched, still-bulleted item, and `-` is not `#`.
   * 2. Only then is a leading bullet marker stripped (`- ` or `* `, dash or asterisk followed by a space), mirroring
   *    the indentation a YAML block scalar carries in. So `- #tag` becomes the value `#tag`.
   * 3. Blank results (an empty line, or a comment line) are dropped from the final list.
   *
   * A `#` that is not the first character of a trimmed item (a trailing or mid-value `#`) is left alone; unlike
   * {@link ActionInput.pairs}, `list` has no trailing-comment rule, only a whole-line one.
   *
   * Absent or `""` fails as missing data (see {@link ActionInput.string}), so `Config.withDefault([])` is load-bearing
   * at every optional-input call site: omitting an optional multi-value input otherwise fails the read outright. A
   * whitespace-only value (a block scalar holding only a newline) is present, and parses to `[]`.
   *
   * **Gotchas**
   *
   * Drop full-line comments before stripping bullets: only a line beginning with `#` is a comment; a `- #tag` item
   * must survive as `#tag`.
   *
   * **Example** (Preserve a hash after a bullet)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { ActionInput } from "@beep/github-actions/ActionInput"
   *
   * const paths = ActionInput.list("paths")
   * Effect.runSync(paths.pipe(Effect.provide(ActionInput.layer({ paths: "# ignored\n- #tag\n* src" }))))
   * // => ["#tag", "src"]
   * ```
   *
   * @category constructors
   */
  static readonly list = (name: string): Config.Config<ReadonlyArray<string>> =>
    Config.String(inputVariable(name)).pipe(
      Config.mapEffect((raw): Effect.Effect<ReadonlyArray<string>, Config.ConfigError> => {
        const trimmed = stripSpaces(raw)
        if (Str.isEmpty(trimmed)) {
          return Effect.succeed([])
        }
        if (Str.startsWith("[")(trimmed)) {
          return Result.match(UnknownValue.FromJson.decodeUnknownResult(trimmed), {
            onFailure: () => Effect.fail(configError(`Input "${name}" looks like JSON but could not be parsed`, raw)),
            onSuccess: (parsed) =>
              StringList.is(parsed)
                ? Effect.succeed(parsed)
                : Effect.fail(configError(`Input "${name}" is a JSON array but not an array of strings`, raw))
          })
        }
        return Effect.succeed(
          pipe(
            Str.split(trimmed, /[\n,]/),
            A.map(stripSpaces),
            A.filter((item) => !Str.startsWith("#")(item)),
            A.map((item) =>
              Str.startsWith("- ")(item) || Str.startsWith("* ")(item) ? pipe(item, Str.slice(2), stripSpaces) : item
            ),
            A.filter(Str.isNonEmpty)
          )
        )
      })
    )

  /**
   * A `key=value` input, one pair per line, with `#` comments stripped.
   *
   * **Details**
   *
   * Only the first `=` splits, so a value may contain one.
   *
   * An empty key (`=value`, or a bare `=`) is always rejected: `{ "": v }` cannot be what a workflow meant, and the
   * damage would land far from the typo: an empty key becomes a filter that matches nothing, and the run reports zero
   * results with no indication why. An empty value (`key=`) is accepted unless `requireValue` is set, because setting
   * a property to the empty string is legitimate. Every rejection names the offending line.
   *
   * Absent or `""` fails as missing data (see {@link ActionInput.string}): `Config.withDefault({})` is the idiom for an
   * optional pairs input.
   *
   * @category constructors
   */
  static readonly pairs = pairs

  /**
   * A JSON-valued input, decoded through a schema.
   *
   * **Details**
   *
   * Absent or `""` fails as missing data before any JSON parsing runs (see {@link ActionInput.string}):
   * `Config.withDefault` or `Config.option` for an optional input. A present value that is not valid JSON, or does
   * not satisfy the schema, fails carrying its `actual` and is never swallowed by a default.
   *
   * There is no `schemaOption`: `ActionInput.schema(name, S).pipe(Config.option)` yields `Config<Option<A>>` with
   * missing as `None` and a malformed value still failing; core's `Config.option` lets validation errors propagate,
   * which is exactly the missing-versus-malformed split above.
   *
   * @category constructors
   */
  static readonly schema = schema

  /**
   * A `ConfigProvider` over a record of runner variables or input names.
   *
   * **Details**
   *
   * The record dual-accepts, and the split is the `INPUT_` prefix:
   *
   * - A key already spelled as a runner variable (`INPUT_BIOME-VERSION`, `PLAIN_VAR`) is read verbatim.
   * - Any other key is treated as an input name, `with:`-block style (`{ "biome-version": "2.3.14" }`), and serves the
   *   variable this module derives for it (`ActionInput.variable`). This is the spelling to prefer in tests: a
   *   hand-written `INPUT_BIOME_VERSION` (underscore where the runner keeps the dash) reads as absent and the default
   *   silently applies, and the input-name form makes that class of bug unrepresentable: the mangling never leaves
   *   this module.
   *
   * When both spellings of the same input are present and non-empty, the explicit `INPUT_`-spelled entry wins.
   *
   * A flat single-segment lookup additionally tries the `INPUT_` derivation of the name first, mirroring the order
   * the production runtime installs ({@link ActionInput.providerOver} via `layerDefault`), so a bare
   * `Config.String("biome-version")` resolves under this provider exactly as it does inside `Action.run`. Nested and
   * numeric paths pass through as the joined spelling only.
   *
   * Otherwise the path is joined with `_`, spaces become underscores and the whole is uppercased; and an empty string
   * reads as absent, because the runner sets unsupplied inputs to `""` and treating that as present would make every
   * optional input look supplied. That rule applies to input-name entries too: `{ "flag": "" }` is an unsupplied
   * input.
   *
   * Taking the environment as an argument rather than reading `process.env` is what makes inputs testable without
   * mutating the test process, and it is required: ambient process state is never read behind a caller's back (the
   * package rule stated on `ChildEnv`). On a runner, pass `process.env`.
   *
   * A bare `ConfigProvider.fromEnv` cannot serve input-name keys. Composed beneath this provider or
   * {@link ActionInput.providerOver}, it uppercases the config path, so `{ "target-branch": "trunk" }` is looked up as
   * `TARGET-BRANCH`, never matches, and the read falls through to whatever default the call site supplies. It fails
   * green: nothing errors, the suite passes against the default, and the test's name claims it proved the input was
   * read.
   *
   * Runner-variable keys (`INPUT_TARGET-BRANCH`, `PLAIN_VAR`) are unaffected: they are already in the spelling
   * `fromEnv` produces, and they resolve. The hazard is specific to keying a `fromEnv` record by input name. Passing
   * the record to this function instead removes the distinction: it dual-accepts both spellings, so neither can miss.
   *
   * **Example** (Resolve an input name through a provider)
   *
   * ```ts
   * import * as Config from "effect/Config"
   * import * as ConfigProvider from "effect/ConfigProvider"
   * import * as Effect from "effect/Effect"
   *
   * import { ActionInput } from "@beep/github-actions/ActionInput"
   *
   * const provider = ActionInput.provider({ "biome-version": "2.3.14" })
   * const version = Config.String("biome-version")
   * Effect.runSync(version.pipe(Effect.provide(ConfigProvider.layer(provider)))) // => "2.3.14"
   * ```
   *
   * @category constructors
   */
  static readonly provider = (env: Readonly<Record<string, string | undefined>>): ConfigProvider.ConfigProvider => {
    const byInputName = A.reduce(R.toEntries(env), HashMap.empty<string, string>(), (found, [key, value]) => {
      const variable = inputVariable(key)
      return !Str.startsWith("INPUT_")(key) && isSupplied(value) && !HashMap.has(found, variable)
        ? HashMap.set(found, variable, value)
        : found
    })
    const lookup = (name: string): O.Option<string> =>
      R.get(env, name).pipe(
        O.filter(isSupplied),
        O.orElse(() => HashMap.get(byInputName, name))
      )
    return ConfigProvider.make((path) => {
      const joined = upperCase(pipe(path, A.map(String), A.join("_"), Str.replaceAll(" ", "_")))
      const value = flatName(path).pipe(
        O.flatMap((name) => lookup(inputVariable(name))),
        O.orElse(() => lookup(joined))
      )
      return value.pipe(
        O.match({ onNone: () => undefined, onSome: (found) => ConfigProvider.makeValue(found) }),
        Effect.succeed
      )
    })
  }

  /**
   * A layer installing {@link ActionInput.provider}.
   *
   * **Details**
   *
   * `ConfigProvider.ConfigProvider` is a `Context.Reference`, so this is a reference override rather than a service.
   *
   * A parameterized layer factory mints a fresh reference per call; bind it to a `const` rather than calling it at each
   * composition site.
   *
   * **Example** (Install deterministic action inputs)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { ActionInput } from "@beep/github-actions/ActionInput"
   *
   * const branch = ActionInput.string("branch")
   * Effect.runSync(branch.pipe(Effect.provide(ActionInput.layer({ branch: "trunk" })))) // => "trunk"
   * ```
   *
   * @category layers
   */
  static readonly layer = (env: Readonly<Record<string, string | undefined>>): Layer.Layer<never> =>
    ConfigProvider.layer(ActionInput.provider(env))

  /**
   * Inputs-first resolution layered over an existing provider.
   *
   * **Details**
   *
   * A bare `Config.String("dry-run")` resolves a flat name (one string segment) by first trying the variable the
   * runner would have published for an input of that name (the `INPUT_` derivation this module owns), and only then
   * trying the name unchanged through `ambient`. Anything the runner could not have set as an input (a nested path, a
   * numeric segment) is passed to `ambient` untouched, so no path semantics are invented that the runner does not
   * have.
   *
   * This exists because the runner exposes inputs as `INPUT_<MANGLED>` variables, so a plain-named lookup finds
   * nothing and a bare `Config` read would silently fall back to its `withDefault`. Under this provider a bare read
   * resolves through the same derivation `ActionInput.string` uses, so side-stepping the typed accessors degrades to
   * the right answer instead of to the default.
   *
   * The documented trade: a workflow input named like an environment variable shadows it for bare reads, and because
   * the derivation uppercases, any casing of the name sees the input. An unsupplied input does not shadow: the runner
   * writes `""` for it, and the ambient provider's empty-is-absent rule (which the attempt resolves through) drops it.
   * The `ActionInput` accessors themselves are unaffected: they read `INPUT_<MANGLED>` names, whose re-mangled form
   * (`INPUT_INPUT_…`) never matches, so they fall through to the ambient lookup they always used.
   *
   * A bare `ConfigProvider.fromEnv({ env })` here serves only runner-variable keys. `INPUT_TARGET-BRANCH` and
   * `PLAIN_VAR` resolve; an input-name key like `target-branch` is uppercased to `TARGET-BRANCH`, never matches, and
   * fails green; see {@link ActionInput.provider} for the mechanism. Use `ActionInput.provider(env)`, which
   * dual-accepts both spellings.
   *
   * The single-segment retry above makes the obvious test non-discriminating, which is worth knowing before writing
   * one. Because a bare `Config.String("release-branch")` resolves through the same `INPUT_` derivation as
   * `ActionInput.string("release-branch")`, a test meant to prove the accessor reads the mangled key passes just as
   * well with the accessor swapped for a bare `Config`. Only a bare `fromEnv` underneath tells them apart, and that is
   * the one shape you should never reach for. Test the derivation through `ActionInput.variable` instead of trying to
   * catch it by substitution.
   *
   * **Example** (Prefer runner inputs over ambient names)
   *
   * ```ts
   * import * as Config from "effect/Config"
   * import * as ConfigProvider from "effect/ConfigProvider"
   * import * as Effect from "effect/Effect"
   *
   * import { ActionInput } from "@beep/github-actions/ActionInput"
   *
   * const ambient = ActionInput.provider({ INPUT_BRANCH: "trunk", BRANCH: "main" })
   * const provider = ActionInput.providerOver(ambient)
   * const branch = Config.String("branch")
   * Effect.runSync(branch.pipe(Effect.provide(ConfigProvider.layer(provider)))) // => "trunk"
   * ```
   *
   * @category combinators
   */
  static readonly providerOver = (ambient: ConfigProvider.ConfigProvider): ConfigProvider.ConfigProvider =>
    ConfigProvider.orElse(
      ConfigProvider.make((path) =>
        // The attempt resolves through `ambient` rather than reading an environment of its own, so there is exactly one
        // source of values and exactly one spelling of the derivation (`inputVariable`).
        O.match(flatName(path), {
          onNone: () => Effect.undefined,
          onSome: (name) => ambient.load([inputVariable(name)])
        })
      ),
      ambient
    )

  /**
   * The provider the default action runtime installs: {@link ActionInput.providerOver} composed over the ambient
   * environment lookup.
   *
   * **Details**
   *
   * Installed by `ActionRuntime.layer`, and therefore by `Action.run`: a bare `Config` read inside an action resolves
   * through the runner's `INPUT_` derivation instead of silently missing. A caller-supplied `ConfigProvider` layer
   * still wins by normal layer precedence.
   *
   * The ambient half is whatever provider is explicitly installed when the layer builds, which is how a test injects
   * a deterministic environment, by providing `ConfigProvider.layer(ActionInput.provider(env))` beneath the runtime.
   * Prefer `ActionInput.provider` over a bare `ConfigProvider.fromEnv({ env })`: `fromEnv` serves runner-variable keys
   * fine, but uppercases the config path, so a record keyed by input name never matches and every such read silently
   * takes its default while the suite stays green ({@link ActionInput.provider} has the full account).
   * `ActionInput.provider` dual-accepts both spellings, so neither can miss.
   *
   * When none is installed, a fresh `ConfigProvider.fromEnv()` is built rather than reading the reference's default:
   * core caches that default once per process, and a snapshot taken before the runner's variables are visible would
   * resurrect exactly the missed-input class this layer exists to kill. An action's environment is fixed before the
   * process starts, so production cannot tell the difference; a test mutating `process.env` around `Action.run` can.
   *
   * A bound constant rather than a factory: layers memoize by reference.
   *
   * **Example** (Construct a read with the default provider)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   *
   * import { ActionInput } from "@beep/github-actions/ActionInput"
   *
   * const program = Effect.gen(function* () {
   *   const services = yield* Layer.build(ActionInput.layerDefault)
   *   return yield* ActionInput.string("branch").pipe(Effect.provideContext(services))
   * }).pipe(Effect.scoped)
   * Effect.isEffect(program) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerDefault: Layer.Layer<never> = ConfigProvider.layer(
    Effect.context<never>().pipe(
      Effect.map((context) =>
        context.pipe(
          Context.getOrUndefined(ConfigProvider.ConfigProvider),
          O.fromUndefinedOr,
          O.match({
            onNone: () => ActionInput.providerOver(ConfigProvider.fromEnv()),
            onSome: (installed) => ActionInput.providerOver(installed)
          })
        )
      )
    )
  )
}
