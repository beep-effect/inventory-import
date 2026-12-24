/**
 * The `truthy` lint rule: plain scalars that YAML 1.1 reads as booleans (`yes`, `on` and the rest). Only plain scalars are checked; a quoted `"yes"` is a string and passes.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as O from "@beep/utils/Option"

import { YamlEdit } from "../../YamlEdit.schema.ts"
import type { LintContext } from "../../YamlLintRule.schema.ts"
import { YamlLintDiagnostic, YamlLintSeverity, YamlRule } from "../../YamlLintRule.schema.ts"
import type { YamlScalar } from "../../YamlNode.ts"
import { $I } from "../identity.ts"
import { smallLetters } from "../text.ts"
import { positionAt, walkScalars } from "./util.ts"

/**
 * Options for `truthy`: the `allowed` boolean spellings (default `["true", "false"]`) and whether mapping keys
 * are checked (`checkKeys`, default `true` — the workflow `on:` key is the point).
 *
 * **Details**
 *
 * Options for `truthy`: the `allowed` boolean spellings (default
 * `["true", "false"]`) and whether mapping keys are checked (`checkKeys`,
 * default `true` — the workflow `on:` key is the point).
 *
 * **Example** (Validate value-only boolean spelling checks)
 *
 * ```ts
 * import { truthyOptions } from "./truthy.ts"
 * import * as S from "effect/Schema"
 *
 * S.is(truthyOptions)({ allowed: ["true", "false"], checkKeys: false }) // => true
 * ```
 *
 * @see {@link truthyOptions.Encoded} for fields such as `severity` and `allowed`
 * @category models
 */
export class truthyOptions extends S.Opaque<truthyOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    severity: S.optionalKey(YamlLintSeverity).pipe(
      S.annotateKey({
        description: "Reporting level for disallowed boolean-spelling findings, defaulting to `error`"
      })
    ),
    allowed: S.String.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({
        description:
          "Case-sensitive spellings exempted from YAML 1.1 boolean-family checks, defaulting to `true` and `false`"
      })
    ),
    checkKeys: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Whether mapping keys are checked for disallowed YAML 1.1 boolean spellings, defaulting to `true`"
      })
    )
  }).pipe(
    $I.annotate("TruthyOptions", {
      description:
        'Options for `truthy`: the `allowed` boolean spellings (default `["true", "false"]`) and whether mapping keys are checked (`checkKeys`, default `true` — the workflow `on:` key is the point).'
    })
  )
) {}

export declare namespace truthyOptions {
  /**
   * `truthyOptions` as it is encoded.
   *
   * @see {@link truthyOptions} for the schema that checks fields such as `severity` and `allowed`
   * @category models
   */
  export interface Encoded {
    readonly severity?: "error" | "warning"
    readonly allowed?: ReadonlyArray<string>
    readonly checkKeys?: boolean
  }
}

const YAML_1_1_BOOLEAN_FAMILY_SPELLINGS = HashSet.fromIterable([
  "yes",
  "Yes",
  "YES",
  "no",
  "No",
  "NO",
  "on",
  "On",
  "ON",
  "off",
  "Off",
  "OFF",
  "true",
  "True",
  "TRUE",
  "false",
  "False",
  "FALSE"
])

const TRUE_SET = HashSet.fromIterable(["yes", "on", "true"])

/**
 * Reports YAML 1.1 truthy spellings outside the allowed list.
 *
 * **Details**
 *
 * Checks plain scalars, including mapping keys by default. YAML 1.2 treats
 * `yes`, `no`, `on`, and `off` as strings, while readers may interpret them
 * as booleans. Boolean spellings such as `True` and `FALSE` are also checked.
 *
 * **Gotchas**
 *
 * Fixes preserve the parsed value: a real boolean is respelled only when
 * the canonical spelling of the same truth value is allowed, and a string
 * lookalike is quoted. Tagged scalars express explicit intent and are never flagged.
 *
 * **Example** (Identify the boolean spelling rule)
 *
 * ```ts
 * import { truthy } from "./truthy.ts"
 *
 * truthy.id // => "truthy"
 * ```
 *
 * @category constants
 */
const truthyFix: {
  (scalar: YamlScalar, raw: string, allowed: HashSet.HashSet<string>): YamlEdit | undefined
  (raw: string, allowed: HashSet.HashSet<string>): (scalar: YamlScalar) => YamlEdit | undefined
} = dual(3, (scalar: YamlScalar, raw: string, allowed: HashSet.HashSet<string>): YamlEdit | undefined => {
  if (!P.isBoolean(scalar.value)) {
    return YamlEdit.make({ offset: scalar.offset, length: scalar.length, content: `"${raw}"` })
  }
  const respell = HashSet.has(TRUE_SET, smallLetters(raw)) ? "true" : "false"
  return HashSet.has(allowed, respell)
    ? YamlEdit.make({ offset: scalar.offset, length: scalar.length, content: respell })
    : undefined
})

/**
 * Lint rule flagging YAML 1.1 truthy plain-scalar spellings outside the allowed list.
 *
 * @category constants
 */
export const truthy = YamlRule.make({
  id: "truthy",
  check: dual(2, (ctx: LintContext, options: unknown): Iterable<YamlLintDiagnostic> => {
    const allowed = HashSet.fromIterable(
      P.hasProperty(options, "allowed") && S.is(truthyOptions.fields.allowed.schema)(options.allowed)
        ? options.allowed
        : ["true", "false"]
    )
    const checkKeys =
      P.hasProperty(options, "checkKeys") && S.is(truthyOptions.fields.checkKeys.schema)(options.checkKeys)
        ? options.checkKeys
        : true
    const out: Array<YamlLintDiagnostic> = []
    walkScalars(
      ctx.document.contents,
      "Root",
      (scalar) => {
        if (scalar.style !== "plain" || P.isNotUndefined(scalar.tag)) return
        const raw = Str.slice(scalar.offset, scalar.offset + scalar.length)(ctx.text)
        if (!HashSet.has(YAML_1_1_BOOLEAN_FAMILY_SPELLINGS, raw) || HashSet.has(allowed, raw)) return
        const pos = positionAt(ctx.lines, scalar.offset)
        const fix = truthyFix(scalar, raw, allowed)
        out.push(
          YamlLintDiagnostic.make({
            rule: "truthy",
            severity: "error",
            message: `Truthy value "${raw}" is not in the allowed spellings`,
            offset: scalar.offset,
            length: scalar.length,
            line: pos.line,
            character: pos.character,
            ...O.getSomesStruct({ fix: O.fromUndefinedOr(fix) })
          })
        )
      },
      !checkKeys
    )
    return out
  })
})
