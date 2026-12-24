/**
 * The `trailing-spaces` lint rule: spaces and tabs at the end of a line. Trailing spaces inside a quoted or block scalar that carry content are never removed.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { YamlEdit } from "../../YamlEdit.schema.ts"
import type { LintContext } from "../../YamlLintRule.schema.ts"
import { YamlLintDiagnostic, YamlLintSeverity, YamlRule } from "../../YamlLintRule.schema.ts"
import { $I } from "../identity.ts"
import { insideScalarSpan } from "./util.ts"

/**
 * Options for `trailing-spaces` (severity only — nothing to tune).
 *
 * **Details**
 *
 * Validates the reporting severity for trailing-whitespace findings.
 *
 * Options for `trailing-spaces` contain severity only — nothing to tune.
 *
 * **Example** (Validate warning-level whitespace reports)
 *
 * ```ts
 * import { trailingSpacesOptions } from "./trailingSpaces.ts"
 * import * as S from "effect/Schema"
 *
 * S.is(trailingSpacesOptions)({ severity: "warning" }) // => true
 * ```
 *
 * @see {@link trailingSpacesOptions.Encoded} for the `severity` field
 * @category models
 */
export class trailingSpacesOptions extends S.Opaque<trailingSpacesOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    severity: S.optionalKey(YamlLintSeverity).pipe(
      S.annotateKey({
        description: "Reporting level for trailing-whitespace findings, defaulting to `error`"
      })
    )
  }).pipe(
    $I.annotate("TrailingSpacesOptions", {
      description: "Options for `trailing-spaces` (severity only — nothing to tune)."
    })
  )
) {}

export declare namespace trailingSpacesOptions {
  /**
   * `trailingSpacesOptions` as it is encoded.
   *
   * @see {@link trailingSpacesOptions} for the schema that checks the `severity` field
   * @category models
   */
  export interface Encoded {
    readonly severity?: "error" | "warning"
  }
}

/**
 * Reports trailing spaces or tabs at the end of a line, with a deleting fix.
 *
 * **Details**
 *
 * Fix spans use source coordinates and leave line terminators intact,
 * including CRLF terminators.
 *
 * **Gotchas**
 *
 * Trailing whitespace inside scalar content is preserved because it is
 * part of the parsed value; a layout rule and its fix must not corrupt values.
 *
 * **Example** (Identify the whitespace cleanup rule)
 *
 * ```ts
 * import { trailingSpaces } from "./trailingSpaces.ts"
 *
 * trailingSpaces.id // => "trailing-spaces"
 * ```
 *
 * @category constants
 */
export const trailingSpaces = YamlRule.make({
  id: "trailing-spaces",
  check: dual(2, (ctx: LintContext, _options: unknown): Iterable<YamlLintDiagnostic> => {
    const out: Array<YamlLintDiagnostic> = []
    for (const line of ctx.lines) {
      const match = /[ \t]+$/.exec(line.text)
      if (P.isNull(match)) continue
      const runOffset = line.offset + match.index
      // https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-layout-rules-skip-scalar-content.md
      if (insideScalarSpan(ctx.tokens, runOffset)) continue
      out.push(
        YamlLintDiagnostic.make({
          rule: "trailing-spaces",
          severity: "error",
          message: "Trailing whitespace",
          offset: runOffset,
          length: match[0].length,
          line: line.number,
          character: match.index,
          fix: YamlEdit.make({ offset: runOffset, length: match[0].length, content: "" })
        })
      )
    }
    return out
  })
})
