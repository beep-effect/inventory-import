/**
 * The `quoted-strings` lint rule: the quote style of string scalars. A fix requotes only when the value reads back the same.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import * as O from "@beep/utils/Option"

import { YamlEdit } from "../../YamlEdit.schema.ts"
import type { LintContext } from "../../YamlLintRule.schema.ts"
import { StyleVote, YamlLintDiagnostic, YamlLintSeverity, YamlRule } from "../../YamlLintRule.schema.ts"
import type { YamlScalar } from "../../YamlNode.ts"
import { hasWidth } from "../cst.ts"
import { $I } from "../identity.ts"
import { requoteScalarText } from "../requote.ts"
import { positionAt, walkScalars } from "./util.ts"

/**
 * Options for `quoted-strings`: the preferred `quoteType` (default `"double"`) and whether plain string scalars
 * are `required` to be quoted at all (default `false` — only already-quoted scalars are policed).
 *
 * **Details**
 *
 * Validates quote-style preferences and whether plain string scalars require quotes.
 *
 * Options for `quoted-strings`: the preferred `quoteType` (default
 * `"double"`) and whether plain string scalars are `required` to be quoted
 * at all (default `false` — only already-quoted scalars are policed).
 *
 * **Example** (Validate required single quotes)
 *
 * ```ts
 * import { quotedStringsOptions } from "./quotedStrings.ts"
 * import * as S from "effect/Schema"
 *
 * S.is(quotedStringsOptions)({ quoteType: "single", required: true }) // => true
 * ```
 *
 * @see {@link quotedStringsOptions.Encoded} for fields such as `required` and `severity`
 * @category models
 */
export class quotedStringsOptions extends S.Opaque<quotedStringsOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    severity: S.optionalKey(YamlLintSeverity).pipe(
      S.annotateKey({
        description: "Reporting level for string-quoting findings, defaulting to `error`"
      })
    ),
    // literal-case: yamllint's quote-type option, which a config file writes as is
    quoteType: S.optionalKey(S.Literals(["single", "double"])).pipe(
      S.annotateKey({
        description:
          "Required quote style for quoted string values and sequence items, excluding mapping keys and defaulting to `double`"
      })
    ),
    required: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description:
          "Whether plain string values and sequence items must be quoted, excluding mapping keys and defaulting to `false`"
      })
    )
  }).pipe(
    $I.annotate("QuotedStringsOptions", {
      description:
        'Options for `quoted-strings`: the preferred `quoteType` (default `"double"`) and whether plain string scalars are `required` to be quoted at all (default `false` — only already-quoted scalars are policed).'
    })
  )
) {}

export declare namespace quotedStringsOptions {
  /**
   * `quotedStringsOptions` as it is encoded.
   *
   * @see {@link quotedStringsOptions} for the schema that checks fields such as `required` and `severity`
   * @category models
   */
  export interface Encoded {
    readonly required?: boolean
    readonly severity?: "error" | "warning"
    readonly quoteType?: "single" | "double"
  }
}

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-shared-requote-modes.md
const safeQuoteFix: {
  (ctx: LintContext, scalar: YamlScalar, quote: '"' | "'"): O.Option<YamlEdit>
  (scalar: YamlScalar, quote: '"' | "'"): (ctx: LintContext) => O.Option<YamlEdit>
} = dual(3, (ctx: LintContext, scalar: YamlScalar, quote: '"' | "'"): O.Option<YamlEdit> =>
  requoteScalarText(ctx.text, scalar, quote, "Conservative").pipe(
    O.map((content) => YamlEdit.make({ offset: scalar.offset, length: scalar.length, content }))
  )
)

/**
 * Enforces quote-style policy for string value scalars and sequence items.
 *
 * **Details**
 *
 * Mapping keys are outside this rule's scope. Already-quoted string values
 * vote their quote style during inference; plain scalars do not vote.
 *
 * **Gotchas**
 *
 * A quote swap or wrap has a fix only when it preserves the parsed value:
 * the scalar must be single-line, without escapes, target-style quote
 * characters, tags, or anchors. Otherwise the diagnostic has no fix.
 *
 * **Example** (Identify the string quoting rule)
 *
 * ```ts
 * import { quotedStrings } from "./quotedStrings.ts"
 *
 * quotedStrings.id // => "quoted-strings"
 * ```
 *
 * @category constants
 */
export const quotedStrings = YamlRule.make({
  id: "quoted-strings",
  check: dual(2, (ctx: LintContext, options: unknown): Iterable<YamlLintDiagnostic> => {
    const quoteType =
      P.hasProperty(options, "quoteType") && S.is(quotedStringsOptions.fields.quoteType.schema)(options.quoteType)
        ? options.quoteType
        : "double"
    const required =
      P.hasProperty(options, "required") && S.is(quotedStringsOptions.fields.required.schema)(options.required)
        ? options.required
        : false
    const quote = quoteType === "double" ? '"' : "'"
    const wrongStyle = quoteType === "double" ? "single-quoted" : "double-quoted"
    const out: Array<YamlLintDiagnostic> = []
    walkScalars(
      ctx.document.contents,
      "Root",
      (scalar) => {
        if (!P.isString(scalar.value)) return
        if (scalar.style === wrongStyle) {
          const fix = safeQuoteFix(ctx, scalar, quote)
          const pos = positionAt(ctx.lines, scalar.offset)
          out.push(
            YamlLintDiagnostic.make({
              rule: "quoted-strings",
              severity: "error",
              message: `String should use ${quoteType} quotes`,
              offset: scalar.offset,
              length: scalar.length,
              line: pos.line,
              character: pos.character,
              ...O.getSomesStruct({ fix })
            })
          )
          return
        }
        if (required && scalar.style === "plain" && hasWidth(scalar)) {
          const fix = safeQuoteFix(ctx, scalar, quote)
          const pos = positionAt(ctx.lines, scalar.offset)
          out.push(
            YamlLintDiagnostic.make({
              rule: "quoted-strings",
              severity: "error",
              message: `String should be quoted (${quoteType})`,
              offset: scalar.offset,
              length: scalar.length,
              line: pos.line,
              character: pos.character,
              ...O.getSomesStruct({ fix })
            })
          )
        }
      },
      true
    )
    return out
  }),
  infer: (ctx) => {
    const out: Array<StyleVote> = []
    walkScalars(
      ctx.document.contents,
      "Root",
      (scalar) => {
        if (!P.isString(scalar.value)) return
        if (scalar.style !== "single-quoted" && scalar.style !== "double-quoted") return
        const pos = positionAt(ctx.lines, scalar.offset)
        out.push(
          StyleVote.make({
            dimension: "quoteType",
            value: scalar.style === "single-quoted" ? "single" : "double",
            offset: scalar.offset,
            length: scalar.length,
            line: pos.line,
            character: pos.character
          })
        )
      },
      true
    )
    return out
  }
})
