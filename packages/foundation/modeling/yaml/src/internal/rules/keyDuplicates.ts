/**
 * The `key-duplicates` lint rule: two keys of one mapping that read as the same value. Keys are compared by their resolved value, not by their source text.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as MutableHashSet from "effect/MutableHashSet"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import type { LintContext } from "../../YamlLintRule.schema.ts"
import { YamlLintDiagnostic, YamlLintSeverity, YamlRule } from "../../YamlLintRule.schema.ts"
import type { YamlNode } from "../../YamlNode.ts"
import { YamlMap, YamlScalar, YamlSeq } from "../../YamlNode.ts"
import { keyIdentity } from "../composer/block.ts"
import { $I } from "../identity.ts"
import { scalarText } from "../text.ts"
import { positionAt } from "./util.ts"

const isMap = S.is(YamlMap)
const isScalar = S.is(YamlScalar)
const isSeq = S.is(YamlSeq)

/**
 * Options for `key-duplicates` (severity only — duplicates are duplicates).
 *
 * **Details**
 *
 * Configure the reporting severity for duplicate mapping keys.
 *
 * Options for `key-duplicates` (severity only — duplicates are duplicates).
 *
 * **Example** (Decode key-duplicates options)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema";
 * import { keyDuplicatesOptions } from "./keyDuplicates.ts";
 *
 * const options = await S.decodeEffect(keyDuplicatesOptions)({ severity: "warning" }).pipe(Effect.runPromise);
 * options.severity // => "warning"
 * ```
 *
 * @see {@link keyDuplicatesOptions.Encoded} for the `severity` field
 * @category models
 */
export class keyDuplicatesOptions extends S.Opaque<keyDuplicatesOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    severity: S.optionalKey(YamlLintSeverity).pipe(
      S.annotateKey({
        description: "Reporting level for duplicate mapping-key findings, defaulting to `error`"
      })
    )
  }).pipe(
    $I.annotate("KeyDuplicatesOptions", {
      description: "Options for `key-duplicates` (severity only — duplicates are duplicates)."
    })
  )
) {}

export declare namespace keyDuplicatesOptions {
  /**
   * `keyDuplicatesOptions` as it is encoded.
   *
   * @see {@link keyDuplicatesOptions} for the schema that checks the `severity` field
   * @category models
   */
  export interface Encoded {
    readonly severity?: "error" | "warning"
  }
}

const checkKey: {
  (key: YamlScalar, seen: MutableHashSet.MutableHashSet<string>, out: Array<YamlLintDiagnostic>, ctx: LintContext): void
  (
    seen: MutableHashSet.MutableHashSet<string>,
    out: Array<YamlLintDiagnostic>,
    ctx: LintContext
  ): (key: YamlScalar) => void
} = dual(
  4,
  (
    key: YamlScalar,
    seen: MutableHashSet.MutableHashSet<string>,
    out: Array<YamlLintDiagnostic>,
    ctx: LintContext
  ): void => {
    const id = keyIdentity(key, ctx.text)
    if (MutableHashSet.has(seen, id)) {
      const pos = positionAt(ctx.lines, key.offset)
      out.push(
        YamlLintDiagnostic.make({
          rule: "key-duplicates",
          severity: "error",
          message: `Duplicate key: ${scalarText(key.value)}`,
          offset: key.offset,
          length: key.length,
          line: pos.line,
          character: pos.character
        })
      )
    }
    MutableHashSet.add(seen, id)
  }
)

const walkMap: {
  (node: YamlMap, text: string, out: Array<YamlLintDiagnostic>, ctx: LintContext): void
  (text: string, out: Array<YamlLintDiagnostic>, ctx: LintContext): (node: YamlMap) => void
} = dual(4, (node: YamlMap, text: string, out: Array<YamlLintDiagnostic>, ctx: LintContext): void => {
  const seen = MutableHashSet.empty<string>()
  for (const pair of node.items) {
    if (isScalar(pair.key)) checkKey(pair.key, seen, out, ctx)
    walk(pair.key, text, out, ctx)
    walk(pair.value, text, out, ctx)
  }
})

const walk: {
  (node: YamlNode | null, text: string, out: Array<YamlLintDiagnostic>, ctx: LintContext): void
  (text: string, out: Array<YamlLintDiagnostic>, ctx: LintContext): (node: YamlNode | null) => void
} = dual(4, (node: YamlNode | null, text: string, out: Array<YamlLintDiagnostic>, ctx: LintContext): void => {
  if (P.isNull(node)) return
  if (isMap(node)) {
    walkMap(node, text, out, ctx)
    return
  }
  if (isSeq(node)) {
    for (const item of node.items) walk(item, text, out, ctx)
  }
})

/**
 * Report duplicate mapping keys anywhere in the document.
 *
 * **Details**
 *
 * Every occurrence after the first is reported within its mapping. Key
 * identity includes type and value, so an integer key `1` does not collide
 * with the string key `"1"`. The lint context composes with engine duplicate
 * checks disabled so this rule owns the policy.
 *
 * **Gotchas**
 *
 * There is no fix: dropping a mapping pair changes the document's meaning.
 *
 * **Example** (Find a repeated mapping key)
 *
 * ```ts
 * import { keyDuplicates } from "./keyDuplicates.ts";
 * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint";
 *
 * const config = YamlLintConfig.make({
 *   rules: { "key-duplicates": {} },
 * });
 * const diagnostics = YamlLint.run("name: Ada\nname: Grace\n", [keyDuplicates], config);
 * diagnostics.length // => 1
 * ```
 *
 * @category constants
 */
export const keyDuplicates = YamlRule.make({
  id: "key-duplicates",
  check: dual(2, (ctx: LintContext, _options: unknown): Iterable<YamlLintDiagnostic> => {
    const out: Array<YamlLintDiagnostic> = []
    walk(ctx.document.contents, ctx.text, out, ctx)
    return out
  })
})
