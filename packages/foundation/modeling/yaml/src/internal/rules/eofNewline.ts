/**
 * The `eof-newline` lint rule: the text ends with exactly one line break. The fix keeps the file's own line-break style.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as O from "@beep/utils/Option"

import { YamlEdit } from "../../YamlEdit.schema.ts"
import type { LintContext, LintLine } from "../../YamlLintRule.schema.ts"
import { YamlLintDiagnostic, YamlLintSeverity, YamlRule } from "../../YamlLintRule.schema.ts"
import type { YamlScalar } from "../../YamlNode.ts"
import { $I } from "../identity.ts"
import { walkScalars } from "./util.ts"

/**
 * Options for `eof-newline` (severity only — nothing to tune).
 *
 * **Details**
 *
 * Configure the reporting severity for a missing final newline.
 *
 * Options for `eof-newline` (severity only — nothing to tune).
 *
 * **Example** (Decode eof-newline options)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema";
 * import { eofNewlineOptions } from "./eofNewline.ts";
 *
 * const options = await S.decodeEffect(eofNewlineOptions)({ severity: "warning" }).pipe(Effect.runPromise);
 * options.severity // => "warning"
 * ```
 *
 * @see {@link eofNewlineOptions.Encoded} for the `severity` field
 * @category models
 */
export class eofNewlineOptions extends S.Opaque<eofNewlineOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    severity: S.optionalKey(YamlLintSeverity).pipe(
      S.annotateKey({
        description: "Reporting level for missing final-newline findings, defaulting to `error`"
      })
    )
  }).pipe(
    $I.annotate("EofNewlineOptions", {
      description: "Options for `eof-newline` (severity only — nothing to tune)."
    })
  )
) {}

export declare namespace eofNewlineOptions {
  /**
   * `eofNewlineOptions` as it is encoded.
   *
   * @see {@link eofNewlineOptions} for the schema that checks the `severity` field
   * @category models
   */
  export interface Encoded {
    readonly severity?: "error" | "warning"
  }
}

const isBlankText = (text: string): boolean => /^[ \t]*$/.test(text)

const isBlockStyle = (scalar: YamlScalar): boolean =>
  scalar.style === "block-literal" || scalar.style === "block-folded"

const isKeptBlockSpanning: {
  (scalar: YamlScalar, lastLine: LintLine): boolean
  (lastLine: LintLine): (scalar: YamlScalar) => boolean
} = dual(
  2,
  (scalar: YamlScalar, lastLine: LintLine): boolean =>
    scalar.chomp === "keep" &&
    isBlockStyle(scalar) &&
    P.isString(scalar.value) &&
    scalar.offset < lastLine.offset &&
    lastLine.offset < scalar.offset + scalar.length
)

const leadingSpaceCount = (text: string): number => {
  let spaces = 0
  while (text[spaces] === " ") spaces++
  return spaces
}

const contentBreakDecidedByScalarOrUndefined: {
  (ctx: LintContext, lastLine: LintLine, scalar: YamlScalar): boolean | undefined
  (lastLine: LintLine, scalar: YamlScalar): (ctx: LintContext) => boolean | undefined
} = dual(3, (ctx: LintContext, lastLine: LintLine, scalar: YamlScalar): boolean | undefined => {
  if (!isKeptBlockSpanning(scalar, lastLine)) return undefined
  const firstContent = A.findFirst(
    ctx.lines,
    (line) => line.offset > scalar.offset && line.offset < scalar.offset + scalar.length && !isBlankText(line.text)
  )
  // A wholly blank scalar gains a break only when an earlier body
  // line was completed; its lone unfinished line already clips to one.
  if (O.isNone(firstContent))
    return A.some(ctx.lines, (line) => line.offset > scalar.offset && line.offset < lastLine.offset)
  const firstValueContent = A.findFirst(Str.split(String(scalar.value), "\n"), (line) => !isBlankText(line))
  if (O.isNone(firstValueContent)) return undefined
  const sourceSpaces = leadingSpaceCount(firstContent.value.text)
  const valueSpaces = leadingSpaceCount(firstValueContent.value)
  const contentIndentBeyondWhichSpacesAreScalarText = sourceSpaces - valueSpaces
  const blankWithinContentIndentGainsKeepBreak = lastLine.text.length <= contentIndentBeyondWhichSpacesAreScalarText
  return blankWithinContentIndentGainsKeepBreak ? true : undefined
})

const completingAddsContentBreak: {
  (ctx: LintContext, lastLine: LintLine): boolean
  (lastLine: LintLine): (ctx: LintContext) => boolean
} = dual(2, (ctx: LintContext, lastLine: LintLine): boolean => {
  let lastDecidingScalarInWalkOrderWins = false
  walkScalars(ctx.document.contents, "Root", (scalar) => {
    const effect = contentBreakDecidedByScalarOrUndefined(ctx, lastLine, scalar)
    if (P.isNotUndefined(effect)) lastDecidingScalarInWalkOrderWins = effect
  })
  return lastDecidingScalarInWalkOrderWins
})

/**
 * Report a missing final newline, with an inserting fix.
 *
 * **Details**
 *
 * Empty input is accepted. For non-empty input without a final newline, the
 * fix inserts a newline with a zero-length edit at the end of the source.
 * The diagnostic has no fix when completing a keep-chomp scalar blank line
 * would add a retained content newline.
 *
 * **Example** (Find a missing final newline)
 *
 * ```ts
 * import { eofNewline } from "./eofNewline.ts";
 * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint";
 *
 * const config = YamlLintConfig.make({
 *   rules: { "eof-newline": {} },
 * });
 * const diagnostics = YamlLint.run("name: Ada", [eofNewline], config);
 * diagnostics.length // => 1
 * ```
 *
 * @category constants
 */
export const eofNewline = YamlRule.make({
  id: "eof-newline",
  check: dual(2, (ctx: LintContext, _options: unknown): Iterable<YamlLintDiagnostic> => {
    if (Str.isEmpty(ctx.text) || Str.endsWith("\n")(ctx.text)) return []
    const lastLine = ctx.lines[ctx.lines.length - 1]
    if (P.isUndefined(lastLine)) return []
    const addsContentBreak = /^ +$/.test(lastLine.text) && completingAddsContentBreak(ctx, lastLine)
    const fix = addsContentBreak ? undefined : YamlEdit.make({ offset: ctx.text.length, length: 0, content: "\n" })
    return [
      YamlLintDiagnostic.make({
        rule: "eof-newline",
        severity: "error",
        message: "No newline at end of file",
        offset: ctx.text.length,
        length: 0,
        line: lastLine.number,
        character: lastLine.text.length,
        ...O.getSomesStruct({ fix: O.fromUndefinedOr(fix) })
      })
    ]
  })
})
