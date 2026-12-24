/**
 * The `parse-validity` lint rule: reports the parser's errors as lint diagnostics. Every parse error appears once, at the parser's own position.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import type { LintContext } from "../../YamlLintRule.schema.ts"
import { YamlLintDiagnostic, YamlRule } from "../../YamlLintRule.schema.ts"
import { $I } from "../identity.ts"

/**
 * parse-validity accepts no options; the config layer additionally rejects any attempt to set a severity or
 * `"off"` on this rule.
 *
 * **Details**
 *
 * Validates the empty options object for the always-on parse-validity rule.
 *
 * parse-validity accepts no options; the config layer additionally rejects
 * every attempt to set a severity or `"off"` on this rule.
 *
 * **Example** (Validate empty parse-validity options)
 *
 * ```ts
 * import { parseValidityOptions } from "./parseValidity.ts"
 * import * as S from "effect/Schema"
 *
 * S.is(parseValidityOptions)({}) // => true
 * ```
 *
 * @see {@link parseValidityOptions.Encoded} for the empty options record
 * @category models
 */
export class parseValidityOptions extends S.Opaque<parseValidityOptions, { readonly brand: unique symbol }>()(
  S.Struct({}).pipe(
    $I.annotate("ParseValidityOptions", {
      description:
        'parse-validity accepts no options; the config layer additionally rejects any attempt to set a severity or `"off"` on this rule.'
    })
  )
) {}

export declare namespace parseValidityOptions {
  /**
   * `parseValidityOptions` as it is encoded.
   *
   * @see {@link parseValidityOptions} for the schema that checks the empty options record
   * @category models
   */
  export interface Encoded {}
}

/**
 * Bridges recovered parser diagnostics into the always-on parse-validity lint rule.
 *
 * **Details**
 *
 * Engine errors remain lint errors, and engine warnings remain warnings.
 * This bridge lets linting report findings on documents that do not parse.
 * Duplicate-key policy belongs to the configurable key-duplicates rule.
 *
 * **Example** (Identify the mandatory parser rule)
 *
 * ```ts
 * import { parseValidity } from "./parseValidity.ts"
 *
 * parseValidity.id // => "parse-validity"
 * ```
 *
 * @category constants
 */
export const parseValidity = YamlRule.make({
  id: "parse-validity",
  check: dual(2, (ctx: LintContext, _options: unknown): Iterable<YamlLintDiagnostic> => [
    ...A.map(ctx.document.errors, (d) =>
      YamlLintDiagnostic.make({
        rule: "parse-validity",
        severity: "error",
        message: d.message,
        offset: d.offset,
        length: d.length,
        line: d.line,
        character: d.character
      })
    ),
    ...A.map(ctx.document.warnings, (d) =>
      YamlLintDiagnostic.make({
        rule: "parse-validity",
        severity: "warning",
        message: d.message,
        offset: d.offset,
        length: d.length,
        line: d.line,
        character: d.character
      })
    )
  ])
})
