/**
 * Which secrets a stage takes from 1Password, and where their references are written.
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

import type { StagePlan } from "./Stage.schema.ts"
import { previewPasswordVariable, testPasswordOf } from "./StagePlan.rules.ts"
import { $InfraId } from "./internal/identity.ts"

const $I = $InfraId.create("OpReferences")

/** An env-file line, with only its surrounding whitespace removed. */
const ReferenceLine = S.Trim.pipe(
  $I.annoteSchema("ReferenceLine", { description: "An env-file line without surrounding whitespace" })
)

/** The file of references, from this package's folder. */
export const opEnvFile = "env/op.env"

/**
 * The owner's own references, from this package's folder: a file git ignores, so the names of his vault and items
 * stay out of the repository. Its lines are read after `op.env`'s, so a name in both takes this file's.
 */
export const ownEnvFile = "env/op.env.local"

/** A 1Password reference written bare in an env file. */
const BareReference = S.String.check(S.isPattern(/^op:\/\/[^\s<>"/]+\/[^\s<>"/]+\/[^\s<>"]+$/)).pipe(
  $I.annoteSchema("BareReference", { description: "op://vault/item/field, without spaces or quotes" })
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
  $I.annoteSchema("QuotedReference", { description: '"op://vault/item/field", in double quotes' })
)

/**
 * An env-file reference, with only enclosing quotes removed; encoded bare where it can be, else in its quotes.
 *
 * @category schemas
 */
export const ReferenceValue = S.Union([BareReference, QuotedReference]).pipe(
  $I.annoteSchema("ReferenceValue", { description: "A bare or quoted 1Password reference from an env file" })
)

/**
 * The decoded value of `ReferenceValue`.
 *
 * @category models
 */
export type ReferenceValue = typeof ReferenceValue.Type

/**
 * `ReferenceValue` on the wire.
 *
 * @category models
 */
export declare namespace ReferenceValue {
  export type Encoded = string
}

/**
 * The references `op.env` gives for the names asked for. A name with no line, a commented line, or a line that is
 * not a reference is left out; the last line of a name wins, as in any env file.
 *
 * @example
 * referencesIn({ text: "A=op://v/i/f\n# B=op://v/i/g\nC=hunter2", names: ["A", "B", "C"] }) // { A: "op://v/i/f" }
 */
export const referencesIn = (input: {
  readonly text: string
  readonly names: ReadonlyArray<string>
}): Record<string, string> => {
  const lines = A.filterMap(Str.split("\n")(input.text), (line) => S.decodeResult(ReferenceLine)(line))
  return R.getSomes(
    R.fromEntries(
      A.map(input.names, (name) => [
        name,
        A.findLast(lines, Str.startsWith(`${name}=`)).pipe(
          O.flatMap((line) => S.decodeOption(ReferenceValue)(Str.slice(name.length + 1)(line)))
        )
      ])
    )
  )
}

/**
 * The variables a stage's deploy reads as secrets: the model key where the plan names one, the previews' password
 * where the stage's test accounts are given theirs, the emails that may open a preview where its plan has a gate,
 * and production's sign-up list. Staging reads a `SIGN_UP` too, but the line of that name is production's list, so
 * staging never asks 1Password for it: deployed from a workstation it is closed unless the shell gives one.
 *
 * @example
 * secretNamesOf(planOfProd) // ["OPENROUTER_API_KEY", "SIGN_UP"]
 */
export const secretNamesOf = (plan: StagePlan): ReadonlyArray<string> => [
  ...(plan.modelKey.from === "environment" ? [plan.modelKey.variable] : []),
  ...(testPasswordOf(plan) === "given" ? [previewPasswordVariable] : []),
  ...(plan.access.from === "environment" ? [plan.access.variable] : []),
  ...(plan.kind === "production" ? [plan.signUp.variable] : [])
]
