/**
 * Which secrets a stage takes from 1Password, and where their references are written.
 *
 * **Details**
 *
 * The references live in one file, `env/op.env`: lines `NAME=op://vault/item/field`, references only. A stack reads
 * that file and asks 1Password for the ones its stage needs, through Alchemy's provider; no code holds a reference
 * and no process but that one is ever given a value.
 *
 * Must not break: a line that is not a reference is never handed on, so a value typed into that file by mistake
 * reaches nothing; and a stage is asked only for what its plan names, so a test stage asks 1Password for nothing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { PlanSource, StagePlan, TestPassword } from "./Stage.schema.ts"
import { previewPasswordVariable, stagingPasswordVariable, testPasswordOf } from "./StagePlan.rules.ts"
import { $I } from "./internal/identity.ts"

/**
 * An env-file line's name and value
 *
 * **Details**
 *
 * One `NAME=value` line of an env file, read as its name and what follows the first `=`.
 *
 * @see {@link EnvAssignment.Encoded} for the `name` and `value` fields
 * @category models
 */
export class EnvAssignment extends S.Opaque<EnvAssignment, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.check(S.isPattern(/^[^=]*$/)).pipe(S.annotateKey({ description: "What is left of the first =" })),
    value: S.String.pipe(S.annotateKey({ description: "What is right of the first =" }))
  }).pipe($I.annotate("EnvAssignment", { description: "An env-file line's name and value" }))
) {}

export declare namespace EnvAssignment {
  /**
   * The encoded form accepted by the `EnvAssignment` schema, with `name`, `value`.
   *
   * @see {@link EnvAssignment} for the schema that checks the `name` and `value` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly value: string
  }
}

/**
 * An env-file line read as its name and value
 *
 * **Details**
 *
 * A trimmed env-file line becomes an {@link EnvAssignment} with a name and a value. A line with no `=` is none; a
 * commented line keeps its `#` in its name, so it names no variable.
 *
 * @see {@link EnvLine.Encoded} for the env line supplied as a string
 * @category models
 */
export const EnvLine = S.Trim.pipe(
  S.decodeTo(S.String.check(S.isPattern(/=/, { expected: "a NAME=value line" }))),
  S.decodeTo(
    EnvAssignment,
    SchemaTransformation.transform({
      decode: (line) => ({ name: Str.replace(/=.*$/s, "")(line), value: Str.replace(/^[^=]*=/, "")(line) }),
      encode: ({ name, value }) => `${name}=${value}`
    })
  ),
  $I.annotate("EnvLine", { description: "An env-file line read as its name and value" }),
  withStatics((schema) => ({
    decodeResult: S.decodeResult(schema)
  }))
)

export type EnvLine = typeof EnvLine.Type

export declare namespace EnvLine {
  /**
   * The encoded form accepted by the `EnvLine` schema.
   *
   * @see {@link EnvLine} for the schema that checks the env line supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The file of references, from this package's folder.
 *
 * @category constants
 */
export const opEnvFile = "env/op.env"

/**
 * The owner's own references, from this package's folder: a file git ignores, so the names of his vault and items
 * stay out of the repository. Its lines are read after `op.env`'s, so a name in both takes this file's.
 *
 * @category constants
 */
export const ownEnvFile = "env/op.env.local"

/** A 1Password reference written bare in an env file. */
const BareReference = S.String.check(S.isPattern(/^op:\/\/[^\s<>"/]+\/[^\s<>"/]+\/[^\s<>"]+$/)).pipe(
  $I.annotate("BareReference", { description: "op://vault/item/field, without spaces or quotes" })
)

/**
 * A 1Password reference written in double quotes in an env file, so its names may hold spaces: decoded without its
 * quotes, and encoded with them again.
 */
const QuotedReference = S.String.check(S.isPattern(/^"op:\/\/[^<>"/]+\/[^<>"/]+\/[^<>"]+"$/)).pipe(
  S.decodeTo(
    S.String.check(S.isPattern(/^op:\/\/[^<>"/]+\/[^<>"/]+\/[^<>"]+$/)),
    SchemaTransformation.transform({ decode: Str.slice(1, -1), encode: (value: string) => `"${value}"` })
  ),
  $I.annotate("QuotedReference", { description: '"op://vault/item/field", in double quotes' })
)

/**
 * A bare or quoted 1Password reference from an env file
 *
 * **Details**
 *
 * An env-file reference, with only enclosing quotes removed; encoded bare where it can be, else in its quotes.
 *
 * @see {@link ReferenceValue.Encoded} for the reference value supplied as a string
 * @category models
 */
export const ReferenceValue = S.Union([BareReference, QuotedReference]).pipe(
  $I.annotate("ReferenceValue", { description: "A bare or quoted 1Password reference from an env file" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    decodeResult: S.decodeResult(schema),
    encodeResult: S.encodeResult(schema)
  }))
)

export type ReferenceValue = typeof ReferenceValue.Type

export declare namespace ReferenceValue {
  /**
   * The encoded form accepted by the `ReferenceValue` schema.
   *
   * @see {@link ReferenceValue} for the schema that checks the reference value supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The references `op.env` gives for the names asked for. A name with no line, a commented line, or a line that is
 * not a reference is left out; the last line of a name wins, as in any env file.
 *
 * **Example** (The references op.env gives for the names asked for)
 *
 * ```ts
 * import { referencesIn } from "@beep/infra/OpReferences"
 *
 * referencesIn({ text: "A=op://v/i/f\n# B=op://v/i/g\nC=hunter2", names: ["A", "B", "C"] }) // => { A: "op://v/i/f" }
 * ```
 *
 * @category getters
 */
export const referencesIn = (input: {
  readonly text: string
  readonly names: ReadonlyArray<string>
}): Record<string, string> => {
  const lines = A.filterMap(Str.split("\n")(input.text), (line) => EnvLine.decodeResult(line))
  return R.getSomes(
    R.fromIterableWith(input.names, (name) => [
      name,
      A.findLast(lines, (line) => line.name === name).pipe(O.flatMap((line) => ReferenceValue.decodeOption(line.value)))
    ])
  )
}

/** The variable a source names, or none for a source that is nowhere. */
const variablesOf = PlanSource.match({
  Nowhere: (): ReadonlyArray<string> => [],
  Environment: ({ variable }) => [variable]
})

/**
 * The variables a stage's deploy reads as secrets: the model key where the plan names one, its test-account password
 * where the stage's test accounts are given theirs, the emails that may open a preview where its plan has a gate,
 * and production's sign-up list. Staging reads a `SIGN_UP` too, but the line of that name is production's list, so
 * staging never asks 1Password for it: deployed from a workstation it is closed unless the shell gives one.
 *
 * **Example** (Looking up the production variable names)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { planFor } from "@beep/infra/StagePlan"
 * import { secretNamesOf } from "@beep/infra/OpReferences"
 *
 * const production = planFor("prod").pipe(Result.getOrThrow)
 * secretNamesOf(production) // => ["OPENROUTER_API_KEY", "TYPESAFE_AI_API_KEY", "DISCORD_BOT_TOKEN", "SIGN_UP"]
 * ```
 *
 * @category getters
 */
export const secretNamesOf = (plan: StagePlan): ReadonlyArray<string> => [
  ...variablesOf(plan.modelKey),
  ...variablesOf(plan.scoreKey),
  ...variablesOf(plan.channelToken),
  ...TestPassword.match(testPasswordOf(plan), {
    None: (): ReadonlyArray<string> => [],
    Minted: () => [],
    Given: () => [StagePlan.guards.Staging(plan) ? stagingPasswordVariable : previewPasswordVariable]
  }),
  ...variablesOf(plan.access),
  ...StagePlan.matchOrElse(plan, { Production: ({ signUp }): ReadonlyArray<string> => [signUp.variable] }, () => [])
]
