/**
 * The deploying process's setting readers. Preserve the bytes of any supplied text or secret.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { NonBlankSecret } from "./Secret.ts"
import { $InfraId } from "./identity.ts"

const $I = $InfraId.create("Deployment")

/** A workflow's opt-in switch, enabled only by the exact string true. */
const ExactTrue = S.String.pipe(
  S.decodeTo(S.Boolean, SchemaTransformation.transform({ decode: (value) => value === "true", encode: String })),
  $I.annoteSchema("ExactTrue", { description: "An opt-in setting enabled only by the exact string true" })
)

/** Read a deploy flag that defaults to false when absent. */
export const exactTrueOf = (variable: string): Config.Config<boolean> =>
  Config.schema(ExactTrue, variable).pipe(Config.withDefault(false))

/** Read a secret if it contains a non-whitespace character. */
export const secretOf = (variable: string): Config.Config<O.Option<Redacted.Redacted<string>>> =>
  Config.Redacted(variable).pipe(
    Config.option,
    Config.map(O.filter((value) => value.pipe(Redacted.value, S.is(NonBlankSecret))))
  )

/** Read text if the setting contains any bytes. */
export const textOf = (variable: string): Config.Config<O.Option<string>> =>
  Config.String(variable).pipe(Config.option, Config.map(O.flatMap(S.decodeOption(S.NonEmptyString))))
