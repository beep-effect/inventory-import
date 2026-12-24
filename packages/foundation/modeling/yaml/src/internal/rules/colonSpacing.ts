/**
 * The `colon-spacing` lint rule: the spaces before and after a mapping's colon. Its fix changes only spaces, never a token.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { YamlEdit } from "../../YamlEdit.schema.ts"
import type { LintContext } from "../../YamlLintRule.schema.ts"
import { YamlLintDiagnostic, YamlLintSeverity, YamlRule } from "../../YamlLintRule.schema.ts"
import type { YamlToken } from "../../YamlToken.ts"
import { $I } from "../identity.ts"
import { YamlTokenKind } from "../token.ts"
import { nonNegativeIntegerOption, positiveIntegerOption } from "./util.ts"

/**
 * Options for `colon-spacing`: `maxSpacesBefore` (default 0) and `maxSpacesAfter` (default 1) around the `:`
 * indicator. `maxSpacesBefore: 0` is legal (`key:` needs no space before the colon), but at least one separation
 * space must FOLLOW it — `0` would make the fix emit `a:val`, a plain scalar, not a mapping entry.
 *
 * **Gotchas**
 *
 * `maxSpacesBefore: 0` is legal (`key:` needs no space before the colon),
 * but at least one separation space must FOLLOW it — `0` would make the fix
 * emit `a:val`, a plain scalar, not a mapping entry.
 *
 * **Example** (Decode colon-spacing options)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { colonSpacingOptions } from "./colonSpacing.ts";
 * import * as S from "effect/Schema";
 *
 * const options = await S.decodeEffect(colonSpacingOptions)({ maxSpacesBefore: 0, maxSpacesAfter: 1 }).pipe(Effect.runPromise);
 * options.maxSpacesAfter // => 1
 * ```
 *
 * @see {@link colonSpacingOptions.Encoded} for fields such as `severity` and `maxSpacesBefore`
 * @category models
 */
export class colonSpacingOptions extends S.Opaque<colonSpacingOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    severity: S.optionalKey(YamlLintSeverity).pipe(
      S.annotateKey({
        description: "Reporting level for colon-spacing findings, defaulting to `error`"
      })
    ),
    maxSpacesBefore: S.optionalKey(nonNegativeIntegerOption).pipe(
      S.annotateKey({
        description: "Maximum spaces between preceding line content and a block-mapping `:`, defaulting to 0"
      })
    ),
    maxSpacesAfter: S.optionalKey(positiveIntegerOption).pipe(
      S.annotateKey({
        description:
          "Maximum spaces between a block-mapping `:` and its same-line value, at least 1 and defaulting to 1"
      })
    )
  }).pipe(
    $I.annotate("ColonSpacingOptions", {
      description:
        "Options for `colon-spacing`: `maxSpacesBefore` (default 0) and `maxSpacesAfter` (default 1) around the `:` indicator. `maxSpacesBefore: 0` is legal (`key:` needs no space before the colon), but at least one separation space must FOLLOW it — `0` would make the fix emit `a:val`, a plain scalar, not a mapping entry."
    })
  )
) {}

export declare namespace colonSpacingOptions {
  /**
   * `colonSpacingOptions` as it is encoded.
   *
   * @see {@link colonSpacingOptions} for the schema that checks fields such as `severity` and `maxSpacesBefore`
   * @category models
   */
  export interface Encoded {
    readonly severity?: "error" | "warning"
    readonly maxSpacesBefore?: number
    readonly maxSpacesAfter?: number
  }
}

const readColonLimits = (options: unknown): { readonly maxBefore: number; readonly maxAfter: number } => {
  const opts = P.isObject(options) ? options : {}
  const separationSafeMaxAfter = Math.max(1, P.isNumber(opts.maxSpacesAfter) ? opts.maxSpacesAfter : 1)
  return {
    maxBefore: P.isNumber(opts.maxSpacesBefore) ? opts.maxSpacesBefore : 0,
    maxAfter: separationSafeMaxAfter
  }
}

const isContentBeforeColon = (prev: string | undefined): boolean =>
  P.isNotUndefined(prev) && prev !== "\n" && prev !== "\r" && prev !== "\t"

const valueOnNextLineOrCommentSpacingOwnsIt = (next: string | undefined): boolean =>
  P.isUndefined(next) || next === "\n" || next === "\r" || next === "#"

const spacesBeforeFinding: {
  (text: string, token: YamlToken, maxBefore: number): YamlLintDiagnostic | undefined
  (token: YamlToken, maxBefore: number): (text: string) => YamlLintDiagnostic | undefined
} = dual(3, (text: string, token: YamlToken, maxBefore: number): YamlLintDiagnostic | undefined => {
  let i = token.offset - 1
  while (i >= 0 && text[i] === " ") i--
  const before = token.offset - 1 - i
  const hasContentBefore = isContentBeforeColon(text[i])
  if (!hasContentBefore || before <= maxBefore) return undefined
  return YamlLintDiagnostic.make({
    rule: "colon-spacing",
    severity: "error",
    message: `Too many spaces before ":" (${before} > ${maxBefore})`,
    offset: token.offset - before,
    length: before,
    line: token.line,
    character: token.character - before,
    fix: YamlEdit.make({
      offset: token.offset - before,
      length: before - maxBefore,
      content: ""
    })
  })
})

const spacesAfterFinding: {
  (text: string, token: YamlToken, maxAfter: number): YamlLintDiagnostic | undefined
  (token: YamlToken, maxAfter: number): (text: string) => YamlLintDiagnostic | undefined
} = dual(3, (text: string, token: YamlToken, maxAfter: number): YamlLintDiagnostic | undefined => {
  const start = token.offset + token.length
  let j = start
  while (j < text.length && text[j] === " ") j++
  const after = j - start
  if (valueOnNextLineOrCommentSpacingOwnsIt(text[j])) return undefined
  if (after <= maxAfter) return undefined
  return YamlLintDiagnostic.make({
    rule: "colon-spacing",
    severity: "error",
    message: `Too many spaces after ":" (${after} > ${maxAfter})`,
    offset: start,
    length: after,
    line: token.line,
    character: token.character + token.length,
    fix: YamlEdit.make({
      offset: start,
      length: after - maxAfter,
      content: ""
    })
  })
})

/**
 * Enforces spacing around the block-mapping `:` indicator.
 *
 * **Details**
 *
 * The default permits no spaces before the colon and at most one after it.
 * An explicit-value colon at the head of its line is structure rather than
 * spacing; a comment after the colon belongs to the comments-spacing rule.
 *
 * **Example** (Report colon-spacing violations)
 *
 * ```ts
 * import { colonSpacing } from "./colonSpacing.ts";
 * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint";
 *
 * const config = YamlLintConfig.make({ rules: { "colon-spacing": "error" } });
 * const diagnostics = YamlLint.run("a:  1\n", [colonSpacing], config);
 * diagnostics[0]?.message // => 'Too many spaces after ":" (2 > 1)'
 * ```
 *
 * @category constants
 */
export const colonSpacing = YamlRule.make({
  id: "colon-spacing",
  check: dual(2, (ctx: LintContext, options: unknown): Iterable<YamlLintDiagnostic> => {
    const { maxBefore, maxAfter } = readColonLimits(options)
    const out: Array<YamlLintDiagnostic> = []
    for (const token of ctx.tokens) {
      if (!YamlTokenKind.is.BlockMapValue(token.kind)) continue
      const before = spacesBeforeFinding(ctx.text, token, maxBefore)
      if (P.isNotUndefined(before)) out.push(before)
      const after = spacesAfterFinding(ctx.text, token, maxAfter)
      if (P.isNotUndefined(after)) out.push(after)
    }
    return out
  })
})
