/**
 * GlobString: the branded, validated form of a portable glob pattern string,
 * for config and contract schemas that carry patterns as plain data.
 *
 * **Details**
 *
 * A value is a non-empty string with forward-slash separators, at most 64 KiB
 * long, that {@link GlobPattern.compileResult} compiles under default
 * options. Compilation is pure, so the check runs the same under Node, Bun
 * and the browser.
 *
 * @packageDocumentation
 */

import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { GlobPattern } from "./GlobPattern.schema.ts"
import { $I } from "./internal/identity.ts"
import { MAX_PATTERN_LENGTH } from "./internal/limits.ts"

const compilesUnderDefaults = (value: string): boolean => Result.isSuccess(GlobPattern.compileResult(value))

const GlobStringChecks = S.makeFilterGroup(
  [
    S.makeFilter((value: string) => (Str.isNonEmpty(value) ? undefined : "Glob pattern must not be empty"), {
      title: "Glob String Non Empty",
      description: "A glob pattern string that is not empty."
    }),
    S.makeFilter(
      (value: string) =>
        Str.includes("\\")(value) ? "Glob pattern must use forward slashes instead of backslashes" : undefined,
      {
        title: "Glob String Portable Separator",
        description: "A glob pattern string that uses forward slashes instead of backslashes."
      }
    ),
    S.makeFilter(
      (value: string) =>
        value.length <= MAX_PATTERN_LENGTH
          ? undefined
          : `Glob pattern must not exceed ${MAX_PATTERN_LENGTH} characters`,
      {
        title: "Glob String Max Length",
        description: "A glob pattern string no longer than the matcher's pattern length cap."
      }
    ),
    S.makeFilter(
      (value: string) =>
        compilesUnderDefaults(value) ? undefined : "Glob pattern must compile within the expansion and nesting caps",
      {
        title: "Glob String Compiles",
        description: "A glob pattern string that compiles under default options within the expansion and nesting caps."
      }
    )
  ],
  {
    title: "Glob String",
    description: "Checks for portable glob pattern strings that compile under default options."
  }
)

/**
 * Branded schema for portable, compilable glob pattern strings. Use it where
 * a pattern travels as plain data (a manifest field, a contract record) and
 * is compiled later; reach for `GlobPattern.FromString` when the decoded
 * value should be the compiled matcher itself.
 *
 * **Details**
 *
 * The checks run in order: non-empty, no backslash, at most 64 KiB, then a
 * {@link GlobPattern.compileResult} success under default options, which
 * rejects brace-expansion budget and nesting-depth overruns. `GlobString.make`
 * runs the same checks and throws on failure, so literal construction is a
 * wiring assertion.
 *
 * **Example** (Decode and construct glob strings)
 *
 * ```ts
 * import { GlobString } from "@beep/glob/GlobString";
 * import * as S from "effect/Schema";
 *
 * const decoded = S.decodeUnknownSync(GlobString)("src/**");
 * const made = GlobString.make(".changeset/*.md");
 * console.log(decoded, made) // src/** .changeset/*.md
 * console.log(S.is(GlobString)("src\\*.ts")) // false
 * ```
 *
 * @category schemas
 */
export const GlobString = S.String.check(GlobStringChecks).pipe(
  S.brand("GlobString"),
  $I.annotate("GlobString", {
    description: "A portable non-empty glob pattern string that compiles under default options."
  })
)

/**
 * **Example** (Annotate a decoded glob string)
 *
 * ```ts
 * import { GlobString } from "@beep/glob/GlobString";
 *
 * const pattern: GlobString = GlobString.make("packages/*");
 * console.log(pattern) // packages/*
 * ```
 *
 * @category models
 */
export type GlobString = typeof GlobString.Type

export declare namespace GlobString {
  /**
   * `GlobString` as it is encoded.
   *
   * @category models
   */
  export type Encoded = string
}
