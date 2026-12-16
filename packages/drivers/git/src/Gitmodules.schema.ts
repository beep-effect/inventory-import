/**
 * The typed view over a `.gitmodules` document, and entry-level edits that compile to surgical `GitConfig` edits.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { getSomesStruct } from "@beep/utils/Option"

import type { GitConfigEditError, GitConfigParseError, GitConfigSection } from "./GitConfig.schema.ts"
import { GitConfig } from "./GitConfig.schema.ts"
import { foldCase, quoteJson, serializeHeader, serializeValue } from "./internal/config.ts"
import { $I } from "./internal/identity.ts"

const GitmodulesValue = S.String.check(S.isPattern(/^[^\0]*$/u)).pipe(
  $I.annotate("GitmodulesValue", { description: "A NUL-free git-config field value." })
)

// literal-case: git's own spellings of `submodule.<name>.ignore`, compared after case folding
const SubmoduleIgnore = LiteralKit(["all", "dirty", "untracked", "none"]).pipe(
  $I.annotate("SubmoduleIgnore", { description: "Git's case-folded submodule status-ignore policies." })
)

// literal-case: git's spelling of the third `fetchRecurseSubmodules` setting
const OnDemand = S.Literal("on-demand").pipe(
  $I.annotate("OnDemand", { description: "Git's `on-demand` fetch-recursion setting." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const GitIntegerText = S.String.check(
  S.isPattern(/^[ \t\n\r\v\f]*[+-]?(?:0[xX][0-9a-fA-F]+|0[0-7]*|[1-9][0-9]*)[kKmMgG]?$/)
).pipe(
  $I.annotate("GitIntegerText", {
    description: "A signed decimal, octal or hexadecimal Git integer, optionally suffixed by k, m or g."
  }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const gitTrueWords: ReadonlyArray<string> = ["true", "yes", "on"]
const gitFalseWords: ReadonlyArray<string> = ["", "false", "no", "off"]
const gitIntegerMultipliers: R.ReadonlyRecord<string, number> = { k: 1024, m: 1048576, g: 1073741824 }
const isInt32 = Num.between({ minimum: -2147483648, maximum: 2147483647 })

interface ScaledDigits {
  readonly digits: string
  readonly multiplier: number
}

const scaledDigits = (integer: string): ScaledDigits =>
  O.match(R.get(gitIntegerMultipliers, Str.slice(-1)(integer)), {
    onNone: () => ({ digits: integer, multiplier: 1 }),
    onSome: (multiplier) => ({ digits: Str.slice(0, -1)(integer), multiplier })
  })

const gitIntegerValue = (value: string): number => {
  const text = foldCase(Str.replace(/^[ \t\n\r\v\f]+/, "")(value))
  const { digits, multiplier } = scaledDigits(Str.replace(/^[+-]/, "")(text))
  const normalized = /^0[0-7]+$/.test(digits) ? `0o${digits}` : digits
  return Num.Number(normalized) * multiplier * (Str.startsWith("-")(text) ? -1 : 1)
}

const gitWordBoolean = (folded: string): O.Option<boolean> => {
  if (A.contains(gitTrueWords, folded)) return O.some(true)
  return A.contains(gitFalseWords, folded) ? O.some(false) : O.none()
}

const gitIntegerBoolean = (value: string): O.Option<boolean> =>
  GitIntegerText.is(value)
    ? pipe(
        gitIntegerValue(value),
        O.liftPredicate(isInt32),
        O.map((integer) => integer !== 0)
      )
    : O.none()

// A bare `key` line (no value) is git's boolean-true shorthand.
const gitBoolean = (raw: O.Option<string>): O.Option<boolean> =>
  O.match(raw, {
    onNone: () => O.some(true),
    onSome: (value) => O.orElse(gitWordBoolean(foldCase(value)), () => gitIntegerBoolean(value))
  })

/**
 * One `[submodule "<name>"]` entry of a `.gitmodules` document, decoded into typed fields.
 *
 * **Details**
 *
 * `update` stays raw text: beyond `checkout`, `rebase`, `merge` and `none`, git accepts any `!command`, so a literal
 * union would refuse valid documents. `name` refuses a line break or NUL, which the subsection grammar cannot write.
 *
 * **Example** (Make an entry)
 *
 * ```ts
 * import { GitmodulesEntry } from "@beep/git/Gitmodules"
 *
 * GitmodulesEntry.make({ name: "docs", path: "vendor/docs", url: "../docs.git", ignore: "dirty" }).ignore
 * // => "dirty"
 * ```
 *
 * @see {@link GitmodulesEntry.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GitmodulesEntry extends S.Opaque<GitmodulesEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.check(S.isPattern(/^[^\n\r\0]*$/u)).pipe(
      S.annotateKey({ description: "The submodule's logical name: the section's subsection, case-sensitive." })
    ),
    path: GitmodulesValue.pipe(
      S.annotateKey({
        description: "The submodule's path relative to the superproject root (`submodule.<name>.path`)."
      })
    ),
    url: GitmodulesValue.pipe(S.annotateKey({ description: "The submodule's remote URL (`submodule.<name>.url`)." })),
    branch: S.optionalKey(GitmodulesValue).pipe(
      S.annotateKey({ description: "The branch the submodule tracks (`submodule.<name>.branch`), when recorded." })
    ),
    shallow: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Whether the submodule clones shallow (`submodule.<name>.shallow`), when recorded."
      })
    ),
    update: S.optionalKey(GitmodulesValue).pipe(
      S.annotateKey({ description: "The update strategy (`submodule.<name>.update`), when recorded, as raw text." })
    ),
    ignore: S.optionalKey(SubmoduleIgnore).pipe(
      S.annotateKey({ description: "The status-ignore policy (`submodule.<name>.ignore`), when recorded." })
    ),
    fetchRecurseSubmodules: S.optionalKey(S.Union([S.Boolean, OnDemand])).pipe(
      S.annotateKey({
        description:
          "Whether fetch recurses into the submodule (`submodule.<name>.fetchRecurseSubmodules`), when recorded."
      })
    )
  }).pipe(
    $I.annotate("GitmodulesEntry", {
      description: 'One `[submodule "<name>"]` entry of a `.gitmodules` document, decoded into typed fields.'
    })
  )
) {}

export declare namespace GitmodulesEntry {
  /**
   * {@link GitmodulesEntry} as it is encoded.
   *
   * @see {@link GitmodulesEntry} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly path: string
    readonly url: string
    readonly branch?: string
    readonly shallow?: boolean
    readonly update?: string
    readonly ignore?: "all" | "dirty" | "untracked" | "none"
    readonly fetchRecurseSubmodules?: boolean | "on-demand"
  }
}

const decodeErrorDetails: R.ReadonlyRecord<GitmodulesDecodeError["reason"], (error: GitmodulesDecodeError) => string> =
  {
    MissingPath: (error) => `submodule "${error.submodule}" has no path`,
    MissingUrl: (error) => `submodule "${error.submodule}" has no url`,
    InvalidValue: (error) =>
      `submodule "${error.submodule}": invalid value ${quoteJson(P.isString(error.value) ? error.value : "")} for ${
        P.isString(error.field) ? error.field : "a field"
      }`
  }

/**
 * A `[submodule]` section could not be decoded into a GitmodulesEntry.
 *
 * **Example** (Read the message of a missing path)
 *
 * ```ts
 * import { GitmodulesDecodeError } from "@beep/git/Gitmodules"
 *
 * GitmodulesDecodeError.make({ submodule: "docs", field: "path", reason: "MissingPath" }).message
 * // => "submodule \"docs\" has no path"
 * ```
 *
 * @see {@link GitmodulesDecodeError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class GitmodulesDecodeError extends S.TaggedError<GitmodulesDecodeError, { readonly brand: unique symbol }>(
  $I.id("GitmodulesDecodeError")
)(
  "GitmodulesDecodeError",
  {
    submodule: S.String.pipe(
      S.annotateKey({ description: "The submodule name (the section's subsection) that failed to decode." })
    ),
    field: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The field the failure is about, when it is field-specific." })
    ),
    value: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The offending raw value, when there was one." })),
    reason: LiteralKit(["MissingPath", "MissingUrl", "InvalidValue"]).pipe(
      S.annotateKey({ description: "What went wrong." })
    )
  },
  { description: "A `[submodule]` section could not be decoded into a GitmodulesEntry." }
) {
  /**
   * Whether a value is a `GitmodulesDecodeError`.
   *
   * **Example** (Tell a decode error)
   *
   * ```ts
   * import { GitmodulesDecodeError } from "@beep/git/Gitmodules"
   *
   * GitmodulesDecodeError.is(GitmodulesDecodeError.make({ submodule: "docs", reason: "MissingPath" }))
   * // => true
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(this)

  override get message(): string {
    return decodeErrorDetails[this.reason](this)
  }
}

export declare namespace GitmodulesDecodeError {
  /**
   * {@link GitmodulesDecodeError} as it is encoded.
   *
   * @see {@link GitmodulesDecodeError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "GitmodulesDecodeError"
    readonly submodule: string
    readonly field?: string
    readonly value?: string
    readonly reason: "MissingPath" | "MissingUrl" | "InvalidValue"
  }
}

/**
 * Why `.gitmodules` text could not be read: the text is not git-config, or a submodule entry would not decode.
 *
 * @category errors
 */
export type GitmodulesParseError = GitConfigParseError | GitmodulesDecodeError

interface SubmoduleLine {
  readonly key: string
  readonly value: O.Option<string>
}

interface CollectedSubmodule {
  readonly name: string
  readonly lines: ReadonlyArray<SubmoduleLine>
}

const submoduleName = (section: GitConfigSection): O.Option<string> =>
  foldCase(section.name) === "submodule" ? O.fromUndefinedOr(section.subsection) : O.none()

const sectionLines = (section: GitConfigSection): ReadonlyArray<SubmoduleLine> =>
  A.map(section.entries, (entry) => ({ key: foldCase(entry.key), value: O.fromUndefinedOr(entry.value) }))

// Sections sharing a name merge in first-appearance order, a later line winning over an earlier one.
const collectSubmodules = (config: GitConfig): ReadonlyArray<CollectedSubmodule> => {
  const named = pipe(config.sections, A.map(submoduleName), A.getSomes)
  return A.map(A.dedupe(named), (name) => ({
    name,
    lines: pipe(
      config.sections,
      A.filter((section) => O.contains(submoduleName(section), name)),
      A.flatMap(sectionLines)
    )
  }))
}

// Absent when no line names the field; `O.none()` inside when its last line is a bare key.
const rawField: {
  (key: string): (collected: CollectedSubmodule) => O.Option<O.Option<string>>
  (collected: CollectedSubmodule, key: string): O.Option<O.Option<string>>
} = dual(2, (collected: CollectedSubmodule, key: string): O.Option<O.Option<string>> =>
  pipe(
    collected.lines,
    A.filter((line) => line.key === key),
    A.last,
    O.map((line) => line.value)
  )
)

interface FieldProblem {
  readonly name: string
  readonly field: string
  readonly value: O.Option<string>
}

const invalidField = (problem: FieldProblem): GitmodulesDecodeError =>
  GitmodulesDecodeError.make({
    submodule: problem.name,
    field: problem.field,
    ...getSomesStruct({ value: problem.value }),
    reason: "InvalidValue"
  })

const missingReasons: R.ReadonlyRecord<"path" | "url", GitmodulesDecodeError["reason"]> = {
  path: "MissingPath",
  url: "MissingUrl"
}

const requiredField: {
  (field: "path" | "url"): (collected: CollectedSubmodule) => Result.Result<string, GitmodulesDecodeError>
  (collected: CollectedSubmodule, field: "path" | "url"): Result.Result<string, GitmodulesDecodeError>
} = dual(2, (collected: CollectedSubmodule, field: "path" | "url"): Result.Result<string, GitmodulesDecodeError> =>
  pipe(
    rawField(collected, field),
    O.flatten,
    Result.fromOption(() =>
      GitmodulesDecodeError.make({ submodule: collected.name, field, reason: missingReasons[field] })
    )
  )
)

interface OptionalField<A> {
  readonly collected: CollectedSubmodule
  readonly key: string
  readonly field: string
  readonly decode: (raw: O.Option<string>) => O.Option<A>
}

const optionalField = <A>(request: OptionalField<A>): Result.Result<O.Option<A>, GitmodulesDecodeError> =>
  O.match(rawField(request.collected, request.key), {
    onNone: () => Result.succeed(O.none()),
    onSome: (raw) =>
      pipe(
        request.decode(raw),
        Result.fromOption(() => invalidField({ name: request.collected.name, field: request.field, value: raw })),
        Result.map(O.some)
      )
  })

const ignorePolicy = (raw: O.Option<string>): O.Option<GitmodulesEntry["ignore"] & string> =>
  pipe(raw, O.map(foldCase), O.filter(SubmoduleIgnore.is))

const fetchRecursion = (raw: O.Option<string>): O.Option<boolean | "on-demand"> =>
  pipe(
    raw,
    O.map(foldCase),
    O.filter(OnDemand.is),
    O.match({
      onNone: (): O.Option<boolean | "on-demand"> => gitBoolean(raw),
      onSome: (word): O.Option<boolean | "on-demand"> => O.some(word)
    })
  )

const decodeSubmodule = (collected: CollectedSubmodule): Result.Result<GitmodulesEntry, GitmodulesDecodeError> =>
  pipe(
    Result.all({
      path: requiredField(collected, "path"),
      url: requiredField(collected, "url"),
      branch: optionalField({ collected, key: "branch", field: "branch", decode: (raw) => raw }),
      update: optionalField({ collected, key: "update", field: "update", decode: (raw) => raw }),
      shallow: optionalField({ collected, key: "shallow", field: "shallow", decode: gitBoolean }),
      ignore: optionalField({ collected, key: "ignore", field: "ignore", decode: ignorePolicy }),
      fetchRecurseSubmodules: optionalField({
        collected,
        key: "fetchrecursesubmodules",
        field: "fetchRecurseSubmodules",
        decode: fetchRecursion
      })
    }),
    Result.map((fields) =>
      GitmodulesEntry.make({
        name: collected.name,
        path: fields.path,
        url: fields.url,
        ...getSomesStruct({
          branch: fields.branch,
          shallow: fields.shallow,
          update: fields.update,
          ignore: fields.ignore,
          fetchRecurseSubmodules: fields.fetchRecurseSubmodules
        })
      })
    )
  )

const renderGitBoolean = (value: boolean): string => (value ? "true" : "false")

const renderFetchRecurse = (value: boolean | "on-demand"): string =>
  P.isBoolean(value) ? renderGitBoolean(value) : value

// The optional fields in the order a section writes them, each as the text git reads back.
const optionalFieldTexts = (entry: GitmodulesEntry.Encoded): ReadonlyArray<readonly [string, O.Option<string>]> => [
  ["branch", O.fromUndefinedOr(entry.branch)],
  ["shallow", O.map(O.fromUndefinedOr(entry.shallow), renderGitBoolean)],
  ["update", O.fromUndefinedOr(entry.update)],
  ["ignore", O.fromUndefinedOr(entry.ignore)],
  ["fetchRecurseSubmodules", O.map(O.fromUndefinedOr(entry.fetchRecurseSubmodules), renderFetchRecurse)]
]

const renderEntryLines = (entry: GitmodulesEntry.Encoded): ReadonlyArray<string> => {
  const optional = pipe(
    optionalFieldTexts(entry),
    A.flatMap(([key, value]) =>
      value.pipe(
        A.fromOption,
        A.map((text) => `\t${key} = ${serializeValue(text)}`)
      )
    )
  )
  return [
    serializeHeader("submodule", entry.name),
    `\tpath = ${serializeValue(entry.path)}`,
    `\turl = ${serializeValue(entry.url)}`,
    ...optional
  ]
}

const render = (fields: Gitmodules.Encoded): string => {
  const lines = A.flatMap(fields.entries, renderEntryLines)
  return A.isReadonlyArrayEmpty(lines) ? "" : `${A.join(lines, "\n")}\n`
}

const hasUniqueNames = (entries: ReadonlyArray<GitmodulesEntry>): boolean => {
  const names = A.map(entries, (entry) => entry.name)
  return A.dedupe(names).length === entries.length
}

const submoduleKey: {
  (key: string): (name: string) => { readonly section: string; readonly subsection: string; readonly key: string }
  (name: string, key: string): { readonly section: string; readonly subsection: string; readonly key: string }
} = dual(2, (name: string, key: string) => ({ section: "submodule", subsection: name, key }))

/**
 * The typed view over a `.gitmodules` document: the decoded submodule entries, in first-appearance order.
 *
 * **Details**
 *
 * `stringify` writes a canonical document. To edit a document a person wrote while keeping its comments and layout,
 * parse it as a `GitConfig` and use the entry-level edits here (`setUrl`, `add`, `rename` and the rest), which
 * compile to surgical `GitConfig` edits.
 *
 * **Example** (Decode a document)
 *
 * ```ts
 * import { Gitmodules } from "@beep/git/Gitmodules"
 * import * as Effect from "effect/Effect"
 *
 * const program = Effect.gen(function* () {
 *   const modules: Gitmodules = yield* Gitmodules.parse('[submodule "lib"]\n\tpath = lib\n\turl = ../lib.git\n')
 *   return modules.entries.length
 * })
 * Effect.runSync(program)
 * // => 1
 * ```
 *
 * @see {@link Gitmodules.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class Gitmodules extends S.Class<Gitmodules, { readonly brand: unique symbol }>($I.id("Gitmodules"))(
  {
    entries: S.Array(GitmodulesEntry)
      .check(
        S.makeFilter(hasUniqueNames, { description: "Submodule entries must have distinct case-sensitive names." })
      )
      .pipe(S.annotateKey({ description: "The decoded submodule entries, in first-appearance order." }))
  },
  {
    description:
      "The typed view over a `.gitmodules` document: the decoded submodule entries, in first-appearance order."
  }
) {
  /**
   * Decodes the `[submodule]` sections of a parsed document, or fails naming the first entry that does not decode.
   */
  static fromConfigResult(config: GitConfig): Result.Result<Gitmodules, GitmodulesDecodeError> {
    const decoded = A.map(collectSubmodules(config), decodeSubmodule)
    return pipe(
      Result.all(decoded),
      Result.map((entries) => Gitmodules.make({ entries }))
    )
  }

  /**
   * Parses `.gitmodules` text, failing when it is not git-config or a submodule entry does not decode.
   */
  static parseResult(text: string): Result.Result<Gitmodules, GitmodulesParseError> {
    return pipe(
      GitConfig.parseResult(text),
      Result.flatMap((config) => Gitmodules.fromConfigResult(config))
    )
  }

  /**
   * Parses `.gitmodules` text as an Effect that fails with `GitmodulesParseError`.
   */
  static readonly parse = Effect.fn("Gitmodules.parse")(function* (
    text: string
  ): Effect.fn.Return<Gitmodules, GitmodulesParseError> {
    return yield* Effect.fromResult(Gitmodules.parseResult(text))
  })

  /**
   * The canonical `.gitmodules` text of the entries, quoting values only where git-config needs it.
   */
  stringify(): string {
    return render(this)
  }

  /**
   * A codec between `.gitmodules` text and the typed view: decoding parses, encoding writes the canonical document.
   */
  static readonly FromString: S.Codec<Gitmodules, string> & {
    readonly decodeEffect: (text: string) => Effect.Effect<Gitmodules, S.SchemaError>
    readonly encodeEffect: (modules: Gitmodules) => Effect.Effect<string, S.SchemaError>
    readonly encodeUnknownEffect: (input: unknown) => Effect.Effect<string, S.SchemaError>
  } = S.String.pipe(
    S.decodeTo(
      Gitmodules,
      SchemaTransformation.transformEffect<Gitmodules.Encoded, string>({
        decode: (text: string) =>
          Result.match(Gitmodules.parseResult(text), {
            onFailure: (failure) => Effect.fail(new SchemaIssue.InvalidValue({ message: failure.message }, text)),
            onSuccess: (modules) => Effect.succeed(modules)
          }),
        encode: (fields) => Effect.succeed(render(fields))
      })
    ),
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      encodeEffect: S.encodeEffect(schema),
      encodeUnknownEffect: S.encodeUnknownEffect(schema)
    }))
  )

  /**
   * Decodes the typed view's encoded fields, failing with a `SchemaError` when an entry does not decode.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(this)

  /**
   * Whether two documents hold the same entries, field by field.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(this)

  /**
   * Sets a submodule's url, keeping the rest of the document as written.
   *
   * @category combinators
   */
  static readonly setUrl: {
    /**
     * Data-first: the document, the submodule name, then the url.
     *
     * **Example** (Set a url)
     *
     * ```ts
     * import { GitConfig } from "@beep/git/GitConfig"
     * import { Gitmodules } from "@beep/git/Gitmodules"
     * import * as Effect from "effect/Effect"
     *
     * const program = Effect.gen(function* () {
     *   const config: GitConfig = yield* GitConfig.parse('[submodule "lib"]\n\turl = ../lib.git\n')
     *   const edited = yield* Effect.fromResult(Gitmodules.setUrl(config, "lib", "../new.git"))
     *   return edited.stringify()
     * })
     * Effect.runSync(program)
     * // => "[submodule \"lib\"]\n\turl = ../new.git\n"
     * ```
     */
    (config: GitConfig, name: string, url: string): Result.Result<GitConfig, GitConfigEditError>
    /**
     * Data-last: the submodule name and the url, then the document.
     *
     * **Example** (Set a url in a pipe)
     *
     * ```ts
     * import { GitConfig } from "@beep/git/GitConfig"
     * import { Gitmodules } from "@beep/git/Gitmodules"
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     *
     * const program = Effect.gen(function* () {
     *   const config: GitConfig = yield* GitConfig.parse('[submodule "lib"]\n\turl = ../lib.git\n')
     *   const edited = yield* Effect.fromResult(pipe(config, Gitmodules.setUrl("lib", "../new.git")))
     *   return edited.stringify()
     * })
     * Effect.runSync(program)
     * // => "[submodule \"lib\"]\n\turl = ../new.git\n"
     * ```
     */
    (name: string, url: string): (config: GitConfig) => Result.Result<GitConfig, GitConfigEditError>
  } = dual(3, (config: GitConfig, name: string, url: string): Result.Result<GitConfig, GitConfigEditError> =>
    config.set({ ...submoduleKey(name, "url"), value: url })
  )

  /**
   * Sets a submodule's path, keeping the rest of the document as written.
   *
   * @category combinators
   */
  static readonly setPath: {
    /**
     * Data-first: the document, the submodule name, then the path.
     *
     * **Example** (Set a path)
     *
     * ```ts
     * import { GitConfig } from "@beep/git/GitConfig"
     * import { Gitmodules } from "@beep/git/Gitmodules"
     * import * as Effect from "effect/Effect"
     *
     * const program = Effect.gen(function* () {
     *   const config: GitConfig = yield* GitConfig.parse('[submodule "lib"]\n\tpath = lib\n')
     *   const edited = yield* Effect.fromResult(Gitmodules.setPath(config, "lib", "vendor/lib"))
     *   return edited.stringify()
     * })
     * Effect.runSync(program)
     * // => "[submodule \"lib\"]\n\tpath = vendor/lib\n"
     * ```
     */
    (config: GitConfig, name: string, path: string): Result.Result<GitConfig, GitConfigEditError>
    /**
     * Data-last: the submodule name and the path, then the document.
     *
     * **Example** (Set a path in a pipe)
     *
     * ```ts
     * import { GitConfig } from "@beep/git/GitConfig"
     * import { Gitmodules } from "@beep/git/Gitmodules"
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     *
     * const program = Effect.gen(function* () {
     *   const config: GitConfig = yield* GitConfig.parse('[submodule "lib"]\n\tpath = lib\n')
     *   const edited = yield* Effect.fromResult(pipe(config, Gitmodules.setPath("lib", "vendor/lib")))
     *   return edited.stringify()
     * })
     * Effect.runSync(program)
     * // => "[submodule \"lib\"]\n\tpath = vendor/lib\n"
     * ```
     */
    (name: string, path: string): (config: GitConfig) => Result.Result<GitConfig, GitConfigEditError>
  } = dual(3, (config: GitConfig, name: string, path: string): Result.Result<GitConfig, GitConfigEditError> =>
    config.set({ ...submoduleKey(name, "path"), value: path })
  )

  /**
   * Sets the branch a submodule tracks, or removes it when no branch is given.
   *
   * @category combinators
   */
  static readonly setBranch: {
    /**
     * Data-first: the document, the submodule name, then the branch, if any.
     *
     * **Example** (Set a branch)
     *
     * ```ts
     * import { GitConfig } from "@beep/git/GitConfig"
     * import { Gitmodules } from "@beep/git/Gitmodules"
     * import * as Effect from "effect/Effect"
     *
     * const program = Effect.gen(function* () {
     *   const config: GitConfig = yield* GitConfig.parse('[submodule "lib"]\n\tpath = lib\n')
     *   const edited = yield* Effect.fromResult(Gitmodules.setBranch(config, "lib", "main"))
     *   return edited.stringify()
     * })
     * Effect.runSync(program)
     * // => "[submodule \"lib\"]\n\tpath = lib\n\tbranch = main\n"
     * ```
     */
    (config: GitConfig, name: string, branch?: string): Result.Result<GitConfig, GitConfigEditError>
    /**
     * Data-last: the submodule name and the branch, if any, then the document.
     *
     * **Example** (Remove a branch in a pipe)
     *
     * ```ts
     * import { GitConfig } from "@beep/git/GitConfig"
     * import { Gitmodules } from "@beep/git/Gitmodules"
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     *
     * const program = Effect.gen(function* () {
     *   const config: GitConfig = yield* GitConfig.parse('[submodule "lib"]\n\tbranch = main\n')
     *   const edited = yield* Effect.fromResult(pipe(config, Gitmodules.setBranch("lib", undefined)))
     *   return edited.stringify()
     * })
     * Effect.runSync(program)
     * // => "[submodule \"lib\"]\n"
     * ```
     */
    (name: string, branch?: string): (config: GitConfig) => Result.Result<GitConfig, GitConfigEditError>
  } = dual(
    (args) => !P.isString(args[0]),
    (config: GitConfig, name: string, branch?: string): Result.Result<GitConfig, GitConfigEditError> =>
      O.match(O.fromUndefinedOr(branch), {
        onNone: () => config.unset(submoduleKey(name, "branch")),
        onSome: (value) => config.set({ ...submoduleKey(name, "branch"), value })
      })
  )

  /**
   * Sets whether a submodule clones shallow, or removes the setting when no value is given.
   *
   * @category combinators
   */
  static readonly setShallow: {
    /**
     * Data-first: the document, the submodule name, then the setting, if any.
     *
     * **Example** (Make a submodule shallow)
     *
     * ```ts
     * import { GitConfig } from "@beep/git/GitConfig"
     * import { Gitmodules } from "@beep/git/Gitmodules"
     * import * as Effect from "effect/Effect"
     *
     * const program = Effect.gen(function* () {
     *   const config: GitConfig = yield* GitConfig.parse('[submodule "lib"]\n\tpath = lib\n')
     *   const edited = yield* Effect.fromResult(Gitmodules.setShallow(config, "lib", true))
     *   return edited.stringify()
     * })
     * Effect.runSync(program)
     * // => "[submodule \"lib\"]\n\tpath = lib\n\tshallow = true\n"
     * ```
     */
    (config: GitConfig, name: string, shallow?: boolean): Result.Result<GitConfig, GitConfigEditError>
    /**
     * Data-last: the submodule name and the setting, if any, then the document.
     *
     * **Example** (Remove the setting in a pipe)
     *
     * ```ts
     * import { GitConfig } from "@beep/git/GitConfig"
     * import { Gitmodules } from "@beep/git/Gitmodules"
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     *
     * const program = Effect.gen(function* () {
     *   const config: GitConfig = yield* GitConfig.parse('[submodule "lib"]\n\tshallow = true\n')
     *   const edited = yield* Effect.fromResult(pipe(config, Gitmodules.setShallow("lib", undefined)))
     *   return edited.stringify()
     * })
     * Effect.runSync(program)
     * // => "[submodule \"lib\"]\n"
     * ```
     */
    (name: string, shallow?: boolean): (config: GitConfig) => Result.Result<GitConfig, GitConfigEditError>
  } = dual(
    (args) => !P.isString(args[0]),
    (config: GitConfig, name: string, shallow?: boolean): Result.Result<GitConfig, GitConfigEditError> =>
      O.match(O.fromUndefinedOr(shallow), {
        onNone: () => config.unset(submoduleKey(name, "shallow")),
        onSome: (value) => config.set({ ...submoduleKey(name, "shallow"), value: renderGitBoolean(value) })
      })
  )

  /**
   * Adds a submodule as a new section at the end of the document, keeping every character before it.
   *
   * @category combinators
   */
  static readonly add: {
    /**
     * Data-first: the document, then the entry.
     *
     * **Example** (Add a submodule)
     *
     * ```ts
     * import { GitConfig } from "@beep/git/GitConfig"
     * import { Gitmodules, GitmodulesEntry } from "@beep/git/Gitmodules"
     * import * as Effect from "effect/Effect"
     *
     * const program = Effect.gen(function* () {
     *   const config: GitConfig = yield* GitConfig.parse("")
     *   const entry = GitmodulesEntry.make({ name: "lib", path: "lib", url: "../lib.git" })
     *   const edited = yield* Effect.fromResult(Gitmodules.add(config, entry))
     *   return edited.stringify()
     * })
     * Effect.runSync(program)
     * // => "[submodule \"lib\"]\n\tpath = lib\n\turl = ../lib.git\n"
     * ```
     */
    (config: GitConfig, entry: GitmodulesEntry): Result.Result<GitConfig, GitConfigEditError>
    /**
     * Data-last: the entry, then the document.
     *
     * **Example** (Add a submodule in a pipe)
     *
     * ```ts
     * import { GitConfig } from "@beep/git/GitConfig"
     * import { Gitmodules, GitmodulesEntry } from "@beep/git/Gitmodules"
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     *
     * const program = Effect.gen(function* () {
     *   const config: GitConfig = yield* GitConfig.parse("")
     *   const entry = GitmodulesEntry.make({ name: "lib", path: "lib", url: "../lib.git" })
     *   const edited = yield* Effect.fromResult(pipe(config, Gitmodules.add(entry)))
     *   return edited.stringify()
     * })
     * Effect.runSync(program)
     * // => "[submodule \"lib\"]\n\tpath = lib\n\turl = ../lib.git\n"
     * ```
     */
    (entry: GitmodulesEntry): (config: GitConfig) => Result.Result<GitConfig, GitConfigEditError>
  } = dual(2, (config: GitConfig, entry: GitmodulesEntry): Result.Result<GitConfig, GitConfigEditError> => {
    const steps: ReadonlyArray<readonly [string, O.Option<string>]> = [
      ["path", O.some(entry.path)],
      ["url", O.some(entry.url)],
      ...optionalFieldTexts(entry)
    ]
    const added = config.addSection({ section: "submodule", subsection: entry.name })
    return A.reduce(steps, added, (result, [key, value]) =>
      Result.flatMap(result, (current) =>
        O.match(value, {
          onNone: () => Result.succeed(current),
          onSome: (text) => current.set({ ...submoduleKey(entry.name, key), value: text })
        })
      )
    )
  })

  /**
   * Removes a submodule's section.
   *
   * @category combinators
   */
  static readonly remove: {
    /**
     * Data-first: the document, then the submodule name.
     *
     * **Example** (Remove a submodule)
     *
     * ```ts
     * import { GitConfig } from "@beep/git/GitConfig"
     * import { Gitmodules } from "@beep/git/Gitmodules"
     * import * as Effect from "effect/Effect"
     *
     * const program = Effect.gen(function* () {
     *   const config: GitConfig = yield* GitConfig.parse('[core]\n[submodule "lib"]\n\tpath = lib\n')
     *   const edited = yield* Effect.fromResult(Gitmodules.remove(config, "lib"))
     *   return edited.stringify()
     * })
     * Effect.runSync(program)
     * // => "[core]\n"
     * ```
     */
    (config: GitConfig, name: string): Result.Result<GitConfig, GitConfigEditError>
    /**
     * Data-last: the submodule name, then the document.
     *
     * **Example** (Remove a submodule in a pipe)
     *
     * ```ts
     * import { GitConfig } from "@beep/git/GitConfig"
     * import { Gitmodules } from "@beep/git/Gitmodules"
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     *
     * const program = Effect.gen(function* () {
     *   const config: GitConfig = yield* GitConfig.parse('[core]\n[submodule "lib"]\n\tpath = lib\n')
     *   const edited = yield* Effect.fromResult(pipe(config, Gitmodules.remove("lib")))
     *   return edited.stringify()
     * })
     * Effect.runSync(program)
     * // => "[core]\n"
     * ```
     */
    (name: string): (config: GitConfig) => Result.Result<GitConfig, GitConfigEditError>
  } = dual(2, (config: GitConfig, name: string): Result.Result<GitConfig, GitConfigEditError> =>
    config.removeSection({ section: "submodule", subsection: name })
  )

  /**
   * Renames a submodule by rewriting only its section header.
   *
   * @category combinators
   */
  static readonly rename: {
    /**
     * Data-first: the document, the old name, then the new name.
     *
     * **Example** (Rename a submodule)
     *
     * ```ts
     * import { GitConfig } from "@beep/git/GitConfig"
     * import { Gitmodules } from "@beep/git/Gitmodules"
     * import * as Effect from "effect/Effect"
     *
     * const program = Effect.gen(function* () {
     *   const config: GitConfig = yield* GitConfig.parse('[submodule "lib"]\n\tpath = lib\n')
     *   const edited = yield* Effect.fromResult(Gitmodules.rename(config, "lib", "library"))
     *   return edited.stringify()
     * })
     * Effect.runSync(program)
     * // => "[submodule \"library\"]\n\tpath = lib\n"
     * ```
     */
    (config: GitConfig, oldName: string, newName: string): Result.Result<GitConfig, GitConfigEditError>
    /**
     * Data-last: the old and the new name, then the document.
     *
     * **Example** (Rename a submodule in a pipe)
     *
     * ```ts
     * import { GitConfig } from "@beep/git/GitConfig"
     * import { Gitmodules } from "@beep/git/Gitmodules"
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     *
     * const program = Effect.gen(function* () {
     *   const config: GitConfig = yield* GitConfig.parse('[submodule "lib"]\n\tpath = lib\n')
     *   const edited = yield* Effect.fromResult(pipe(config, Gitmodules.rename("lib", "library")))
     *   return edited.stringify()
     * })
     * Effect.runSync(program)
     * // => "[submodule \"library\"]\n\tpath = lib\n"
     * ```
     */
    (oldName: string, newName: string): (config: GitConfig) => Result.Result<GitConfig, GitConfigEditError>
  } = dual(3, (config: GitConfig, oldName: string, newName: string): Result.Result<GitConfig, GitConfigEditError> =>
    config.renameSection({
      section: "submodule",
      subsection: oldName,
      newSection: "submodule",
      newSubsection: newName
    })
  )
}

export declare namespace Gitmodules {
  /**
   * {@link Gitmodules} as it is encoded.
   *
   * @see {@link Gitmodules} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly entries: ReadonlyArray<GitmodulesEntry.Encoded>
  }
}
