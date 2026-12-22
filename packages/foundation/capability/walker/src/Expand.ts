/**
 * From pattern source to matching files in one call with one typed error: the compile-and-expand recipe.
 *
 * **Details**
 *
 * `Descend` answers "which files match this compiled pattern"; this module answers "which files match this pattern
 * source". The seam between them (compile, fold the compile error, expand, fold the descend error) is small enough
 * that every consumer wrote it themselves, and differently each time. This module is that seam once: one spelling,
 * one error to catch.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Match from "effect/Match"
import type * as Path from "effect/Path"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { GlobPattern, GlobPatternError, GlobPatternOptions } from "@beep/glob/GlobPattern"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { DescendError, DescendOptions, descend } from "./Descend.schema.ts"
import { $I } from "./internal/identity.ts"
import { quoteJson } from "./internal/quote.ts"

/**
 * The phase in which glob expansion failed: compiling the pattern, or walking the filesystem.
 *
 * **Example** (Name the walk phase)
 *
 * ```ts
 * import { ExpansionStage } from "@beep/walker/Expand"
 *
 * ExpansionStage.is.Descend("Descend") // => true
 * ```
 *
 * @see {@link ExpansionStage.Encoded} for the input alternatives `"Compile"` and `"Descend"`
 * @category models
 */
export const ExpansionStage = LiteralKit(["Compile", "Descend"]).pipe(
  $I.annotate("ExpansionStage", {
    description: "The phase in which glob expansion failed: compiling the pattern, or walking the filesystem."
  })
)

export type ExpansionStage = typeof ExpansionStage.Type

export declare namespace ExpansionStage {
  /**
   * {@link ExpansionStage} as it is encoded.
   *
   * @see {@link ExpansionStage} for the schema that distinguishes the cases `"Compile"` and `"Descend"`
   * @category models
   */
  export type Encoded = "Compile" | "Descend"
}

const expansionStage = Match.type<GlobPatternError | DescendError>().pipe(
  Match.tagsExhaustive({
    GlobPatternError: () => ExpansionStage.Enum.Compile,
    DescendError: () => ExpansionStage.Enum.Descend
  })
)

/**
 * Downward traversal options and the required glob matching dialect.
 *
 * **Details**
 *
 * Every {@link DescendOptions} field, plus `glob`, the options the pattern compiles under. `glob` is **required,
 * deliberately**: matching semantics (`dot` above all) are the thing two call sites most easily disagree about, and an
 * optional field invites one site passing `{ dot: true }` and another omitting it. Required means every call site
 * states its dialect in its own source. Pass `GlobPatternOptions.make({})` to mean "the defaults".
 *
 * **Example** (Choose an explicit glob dialect)
 *
 * ```ts
 * import { GlobPatternOptions } from "@beep/glob/GlobPattern"
 * import { CompileAndExpandOptions } from "@beep/walker/Expand"
 *
 * CompileAndExpandOptions.make({ cwd: "/repo", glob: GlobPatternOptions.make({ dot: true }) }).glob.dot // => true
 * ```
 *
 * @see {@link CompileAndExpandOptions.Encoded} for the `glob` field
 * @see {@link GlobPatternOptions} for the settings and defaults used when compiling the pattern
 * @category models
 */
export class CompileAndExpandOptions extends S.Opaque<CompileAndExpandOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    ...DescendOptions.fields,
    glob: GlobPatternOptions.pipe(S.annotateKey({ description: "The explicitly supplied matching dialect." }))
  }).pipe(
    $I.annotate("CompileAndExpandOptions", {
      description: "Downward traversal options and the required glob matching dialect."
    })
  )
) {}

export declare namespace CompileAndExpandOptions {
  /**
   * The plain, unbranded options shape `compileAndExpand` accepts, so a caller can pass an object literal.
   *
   * @see {@link CompileAndExpandOptions} for the schema that checks the `glob` field
   * @category models
   */
  export interface Encoded extends DescendOptions.Encoded {
    readonly glob: GlobPatternOptions.Encoded
  }
}

/**
 * Typed failure raised by compileAndExpand: the single error the compile and expand recipe fails with, so a caller
 * catches one tag rather than folding two error channels by hand.
 *
 * **Details**
 *
 * One tag, two different causes: "your pattern is malformed" and "that directory is unreadable" have different
 * fixes, so `cause` keeps the underlying typed error intact rather than flattening it into a string. Read
 * {@link GlobExpansionError.stage} when only the phase matters; either way the original payload (a guard's
 * `limit`, a descent's `path`) is still there.
 *
 * The cause is a {@link GlobPatternError} during compilation or a {@link DescendError} during traversal.
 *
 * **Example** (Retain the descent failure phase)
 *
 * ```ts
 * import { DescendError } from "@beep/walker/Descend"
 * import { GlobExpansionError } from "@beep/walker/Expand"
 *
 * const cause = DescendError.make({ pattern: "src/*.ts", reason: "UnreadableDirectory", path: "src" })
 * GlobExpansionError.make({ pattern: "src/*.ts", cause }).stage // => "Descend"
 * ```
 *
 * @see {@link GlobExpansionError.Encoded} for fields such as `_tag` and `pattern`
 * @category errors
 */
export class GlobExpansionError extends S.TaggedError<GlobExpansionError, { readonly brand: unique symbol }>(
  $I.id("GlobExpansionError")
)(
  "GlobExpansionError",
  {
    pattern: S.String.pipe(
      S.annotateKey({ description: "The glob pattern's source text, as handed to compileAndExpand." })
    ),
    cause: S.Union([GlobPatternError, DescendError]).pipe(
      S.annotateKey({ description: "The underlying typed failure, intact: a compile guard trip or a descent failure." })
    )
  },
  {
    description:
      "Typed failure raised by compileAndExpand: the single error the compile and expand recipe fails with, so a caller catches one tag rather than folding two error channels by hand."
  }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)

  /**
   * Which phase failed: `"Compile"` when the pattern itself was rejected, `"Descend"` when the filesystem walk failed.
   *
   * **Example** (Inspect the failed expansion stage)
   *
   * ```ts
   * import { DescendError } from "@beep/walker/Descend"
   * import { GlobExpansionError } from "@beep/walker/Expand"
   *
   * const cause = DescendError.make({ pattern: "src/*.ts", reason: "UnreadableDirectory", path: "src" })
   * GlobExpansionError.make({ pattern: "src/*.ts", cause }).stage // => "Descend"
   * ```
   *
   * @category getters
   */
  get stage(): ExpansionStage {
    return expansionStage(this.cause)
  }

  /**
   * The pattern, the failed phase and the original cause, in words.
   *
   * **Details**
   *
   * Pattern text longer than 64 characters is cut short with an ellipsis before being quoted.
   *
   * **Example** (Read an expansion failure message)
   *
   * ```ts
   * import { DescendError } from "@beep/walker/Descend"
   * import { GlobExpansionError } from "@beep/walker/Expand"
   *
   * const cause = DescendError.make({ pattern: "src/*.ts", reason: "UnreadableDirectory", path: "src" })
   * GlobExpansionError.make({ pattern: "src/*.ts", cause }).message
   * // => "glob expansion of \"src/*.ts\" failed during descend: glob descent for \"src/*.ts\" could not read \"src\""
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    const shown = this.pattern.length > 64 ? `${Str.slice(0, 64)(this.pattern)}…` : this.pattern
    const phase = ExpansionStage.match(this.stage, { Compile: () => "compile", Descend: () => "descend" })
    return `glob expansion of ${quoteJson(shown)} failed during ${phase}: ${this.cause.message}`
  }
}

export declare namespace GlobExpansionError {
  /**
   * The plain shape of a {@link GlobExpansionError}.
   *
   * @see {@link GlobExpansionError} for the schema that checks fields such as `_tag` and `pattern`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "GlobExpansionError"
    readonly pattern: string
    readonly cause: GlobPatternError.Encoded | DescendError.Encoded
  }
}

/**
 * Compile a glob pattern and expand it against the filesystem in one call: matching file paths relative to
 * `options.cwd`, POSIX separators, sorted.
 *
 * **Details**
 *
 * The recipe form of `descend`: everything `descend` documents about traversal holds unchanged, because this
 * delegates to it. What this adds is the seam: the pattern arrives as a string, and both failure modes arrive as one
 * {@link GlobExpansionError} with the underlying error kept in `cause`. A missing base directory, a pattern that
 * climbs above `cwd`, and a pattern that matches nothing are all an empty result, not a failure.
 *
 * `FileSystem` and `Path` stay in the requirements and are deliberately not provided here: a library that picks its
 * own filesystem cannot be tested against a fixture tree, and providing `Path` internally would join paths
 * POSIX-style against a caller's win32 filesystem. Provide both once at the application boundary.
 *
 * **Example** (Compile and expand a TypeScript glob)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { GlobPatternOptions } from "@beep/glob/GlobPattern"
 * import { compileAndExpand } from "@beep/walker/Expand"
 *
 * Effect.isEffect(compileAndExpand("src/*.ts", { cwd: "/repo", glob: GlobPatternOptions.make({ dot: true }) })) // => true
 * ```
 *
 * @category programs
 */
export const compileAndExpand: {
  /**
   * Data-last: the options first, the pattern after.
   *
   * **Example** (Expand a pattern in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { GlobPatternOptions } from "@beep/glob/GlobPattern"
   * import { compileAndExpand } from "@beep/walker/Expand"
   *
   * Effect.isEffect(pipe("src/*.ts", compileAndExpand({ cwd: "/repo", glob: GlobPatternOptions.make({}) }))) // => true
   * ```
   */
  (
    options: CompileAndExpandOptions.Encoded
  ): (pattern: string) => Effect.Effect<ReadonlyArray<string>, GlobExpansionError, FileSystem.FileSystem | Path.Path>
  /**
   * Data-first: the pattern, then the options.
   *
   * **Example** (Expand a pattern)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { GlobPatternOptions } from "@beep/glob/GlobPattern"
   * import { compileAndExpand } from "@beep/walker/Expand"
   *
   * Effect.isEffect(compileAndExpand("src/*.ts", { cwd: "/repo", glob: GlobPatternOptions.make({}) })) // => true
   * ```
   */
  (
    pattern: string,
    options: CompileAndExpandOptions.Encoded
  ): Effect.Effect<ReadonlyArray<string>, GlobExpansionError, FileSystem.FileSystem | Path.Path>
} = dual(
  2,
  Effect.fn("Walker.compileAndExpand")(function* (
    pattern: string,
    options: CompileAndExpandOptions.Encoded
  ): Effect.fn.Return<ReadonlyArray<string>, GlobExpansionError, FileSystem.FileSystem | Path.Path> {
    return yield* Effect.fromResult(GlobPattern.compileResult(pattern, GlobPatternOptions.make(options.glob))).pipe(
      Effect.flatMap((compiled) => descend(compiled, options)),
      Effect.mapError((cause) => GlobExpansionError.make({ pattern, cause }))
    )
  })
)
