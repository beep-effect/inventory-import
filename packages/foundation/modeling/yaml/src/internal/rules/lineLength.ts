/**
 * The `line-length` lint rule: lines longer than the configured maximum. A line with no space to break at may be allowed by the options, and it is never broken by a fix.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import type { LintContext } from "../../YamlLintRule.schema.ts"
import { StyleFloor, YamlLintDiagnostic, YamlLintSeverity, YamlRule } from "../../YamlLintRule.schema.ts"
import { $I } from "../identity.ts"
import { nonNegativeIntegerOption } from "./util.ts"

/**
 * Options for `line-length`. `max` defaults to 120 — the kit-native line width (the yamllint id is recognizable;
 * the option surface and defaults are ours).
 *
 * **Details**
 *
 * Configure the maximum permitted line width.
 *
 * Options for `line-length`. `max` defaults to 120 — the kit-native line
 * width (the yamllint id is recognizable; the option surface and defaults
 * are ours).
 *
 * **Example** (Decode line-length options)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema";
 * import { lineLengthOptions } from "./lineLength.ts";
 *
 * const options = await S.decodeEffect(lineLengthOptions)({ max: 80 }).pipe(Effect.runPromise);
 * options.max // => 80
 * ```
 *
 * @see {@link lineLengthOptions.Encoded} for the `severity` and `max` fields
 * @category models
 */
export class lineLengthOptions extends S.Opaque<lineLengthOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    severity: S.optionalKey(YamlLintSeverity).pipe(
      S.annotateKey({
        description: "Reporting level for excessive line-length findings, defaulting to `error`"
      })
    ),
    max: S.optionalKey(nonNegativeIntegerOption).pipe(
      S.annotateKey({
        description: "Maximum line length in UTF-16 code units, excluding the line terminator, defaulting to 120"
      })
    )
  }).pipe(
    $I.annotate("LineLengthOptions", {
      description:
        "Options for `line-length`. `max` defaults to 120 — the kit-native line width (the yamllint id is recognizable; the option surface and defaults are ours)."
    })
  )
) {}

export declare namespace lineLengthOptions {
  /**
   * `lineLengthOptions` as it is encoded.
   *
   * @see {@link lineLengthOptions} for the schema that checks the `severity` and `max` fields
   * @category models
   */
  export interface Encoded {
    readonly severity?: "error" | "warning"
    readonly max?: number
  }
}

const DEFAULT_MAX = 120

/**
 * Report lines longer than the configured maximum.
 *
 * **Details**
 *
 * Lengths count UTF-16 code units and exclude line terminators. Inference
 * records the longest observed line as a floor; the configured maximum
 * remains default-driven.
 *
 * **Gotchas**
 *
 * There is no fix: shortening a line requires reflowing content, which is
 * formatting.
 *
 * **Example** (Find an overlong line)
 *
 * ```ts
 * import { lineLength } from "./lineLength.ts";
 * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint";
 *
 * const config = YamlLintConfig.make({
 *   rules: { "line-length": { max: 5 } },
 * });
 * const diagnostics = YamlLint.run("name: Ada\n", [lineLength], config);
 * diagnostics.length // => 1
 * ```
 *
 * @category constants
 */
export const lineLength = YamlRule.make({
  id: "line-length",
  check: dual(2, (ctx: LintContext, options: unknown): Iterable<YamlLintDiagnostic> => {
    const max =
      P.hasProperty(options, "max") && S.is(lineLengthOptions.fields.max.schema)(options.max)
        ? options.max
        : DEFAULT_MAX
    const out: Array<YamlLintDiagnostic> = []
    for (const line of ctx.lines) {
      if (line.text.length > max) {
        out.push(
          YamlLintDiagnostic.make({
            rule: "line-length",
            severity: "error",
            message: `Line is longer than ${max} characters (${line.text.length})`,
            offset: line.offset + max,
            length: line.text.length - max,
            line: line.number,
            character: max
          })
        )
      }
    }
    return out
  }),
  infer: (ctx) => {
    let longest = 0
    for (const line of ctx.lines) {
      if (line.text.length > longest) longest = line.text.length
    }
    return longest > 0 ? [StyleFloor.make({ dimension: "max", value: longest })] : []
  }
})
