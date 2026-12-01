/**
 * A stack's `secrets` entry: the references of `env/op.env` that the stage needs, read by Alchemy's 1Password
 * provider (Benjamin, 2026-11-22: "use alchemy's built in 1password"). On a workstation the 1Password app asks its
 * owner to authorize the run; the values go to the stack's configuration only, never to the process's environment
 * or to disk.
 *
 * Must not break: in a workflow (`CI` set in the process's environment, which is read directly) this entry does
 * nothing and 1Password is never contacted, because a deploy job is given its secrets by its GitHub environment; a
 * variable already set in the process is not asked for; and a stage that needs no secret asks for none.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import * as OnePassword from "@alchemy.run/1password"
import type * as Secrets from "alchemy/Secrets"
import { Stage } from "alchemy/Stage"

import { opEnvFile, ownEnvFile, referencesIn } from "./OpReferences.rules.ts"
import { $InfraId } from "./internal/identity.ts"

const $I = $InfraId.create("OpReferences")

/** A refusal from the vault provider, retained as the cause when stack construction stops. */
export class SecretReferencesError extends S.TaggedError<SecretReferencesError, { readonly brand: unique symbol }>(
  $I`SecretReferencesError`
)(
  "SecretReferencesError",
  { cause: S.Defect({ includeStack: true }).pipe(S.annotateKey({ description: "The vault provider's failure" })) },
  $I.annoteError<SecretReferencesError>("SecretReferencesError", {
    description: "The vault provider could not load the requested secret references"
  })
) {}

/**
 * `SecretReferencesError` on the wire.
 *
 * @category errors
 */
export declare namespace SecretReferencesError {
  export interface Encoded {
    readonly _tag: "SecretReferencesError"
    readonly cause: S.Json
  }
}

/** A `secrets` entry that reads this package's `env/op.env`. */
export class OpEnvReferences extends Data.TaggedClass("@beep/infra/SecretProvider::OpEnvReferences")<{
  readonly layer: Layer.Layer<never, never, Secrets.SecretsServices>
}> {}

/** Whether the workflow has opted out of workstation reference lookup. */
const ReferenceCI = S.String.pipe(
  S.decodeTo(
    S.Boolean,
    SchemaTransformation.transform({
      decode: (value) => Str.isNonEmpty(value) && value !== "false" && value !== "0",
      encode: String
    })
  ),
  $I.annoteSchema("ReferenceCI", { description: "CI suppresses vault lookup unless unset, empty, false or 0" })
)
const referenceCI = Config.schema(ReferenceCI, "CI").pipe(Config.withDefault(false))

/**
 * The references to ask 1Password for: none in a workflow, none for a variable the process already holds, none when
 * neither file is there, else the ones `op.env` and the owner's own `op.env.local` give for these names.
 */
export const referencesWanted = Effect.fn("OpReferences.referencesWanted")(function* (
  names: ReadonlyArray<string>
): Effect.fn.Return<Record<string, string>, never, FileSystem.FileSystem | Path.Path> {
  // Alchemy puts the process environment after its secrets entries, so read it directly here.
  const processConfig = ConfigProvider.fromEnv({ preserveEmptyStrings: true })
  const workflow = yield* referenceCI.parse(processConfig).pipe(Effect.orDie)
  if (workflow) return R.empty<string, string>()
  // A variable set in the shell wins over this entry anyway, so 1Password is not asked for it: a stage run by hand
  // with its secret exported needs no 1Password in its profile. Set and empty counts as set: Alchemy keeps an empty
  // variable of the process and ranks it over what 1Password answers, so asking would only be thrown away.
  const unset = yield* Effect.filter(
    names,
    (name) => Config.Redacted(name).pipe(Config.option, Config.map(O.isNone)).parse(processConfig).pipe(Effect.orDie),
    { concurrency: 1 }
  )
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const textOf = (file: string) =>
    fs.readFileString(path.resolve(import.meta.dirname, "..", file)).pipe(Effect.orElseSucceed(() => ""))
  const committed = yield* textOf(opEnvFile)
  const own = yield* textOf(ownEnvFile)
  return referencesIn({ text: `${committed}\n${own}`, names: unset })
})

/** The 1Password layer of the stage being deployed: none when it is asked for nothing. */
const loadReferences = Effect.fn("OpReferences.opEnvReferences")(function* (
  names: (stage: string) => ReadonlyArray<string>
): Effect.fn.Return<
  Layer.Layer<never, never, Secrets.SecretsServices>,
  never,
  Stage | FileSystem.FileSystem | Path.Path
> {
  const stage = yield* Stage
  const references = yield* referencesWanted(names(stage))
  // The library types a provider's failure as unknown. A stack's only typed failure is a missing setting, so
  // 1Password refusing (not unlocked, a reference it does not know) stops the stack as a defect, printed whole.
  if (R.isEmptyRecord(references)) return Layer.empty
  const loaded: Layer.Layer<never, SecretReferencesError, Secrets.SecretsServices> = Layer.catch(
    OnePassword.SecretReferences({ references }).layer,
    (cause) => SecretReferencesError.make({ cause }).pipe(Effect.fail, Layer.effectDiscard)
  )
  return loaded.pipe(Layer.orDie)
})

/**
 * The entry for a stack: `names` says which variables a stage reads as secrets.
 *
 * @category secrets
 */
export const opEnvReferences = (names: (stage: string) => ReadonlyArray<string>): OpEnvReferences =>
  new OpEnvReferences({ layer: Layer.unwrap(loadReferences(names)) })
