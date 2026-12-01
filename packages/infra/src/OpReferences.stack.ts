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
) {
  /** The step that failed and what to do, without a reference or a value: the vault's own refusal is the cause. */
  override get message(): string {
    return `1Password did not load the secrets this stage reads by the references in packages/infra/${opEnvFile} and packages/infra/${ownEnvFile}. Unlock the 1Password app and check that each reference names an item it has, or export the variable in the shell, then run again.`
  }
}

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

/**
 * A references file that is there but could not be read. Only a file that is not there counts as absent: one that
 * cannot be read would let a committed reference stand in for the owner's own.
 *
 * @category errors
 */
export class ReferenceFileUnreadable extends S.TaggedError<ReferenceFileUnreadable, { readonly brand: unique symbol }>(
  $I`ReferenceFileUnreadable`
)(
  "ReferenceFileUnreadable",
  {
    file: S.String.pipe(S.annotateKey({ description: "The file, from the package's folder" })),
    cause: S.Defect({ includeStack: true }).pipe(S.annotateKey({ description: "The file system's failure" }))
  },
  $I.annoteError<ReferenceFileUnreadable>("ReferenceFileUnreadable", {
    description: "A references file that is there but could not be read"
  })
) {
  /** Which file, and what to do. */
  override get message(): string {
    return `packages/infra/${this.file} is there but could not be read. Fix its permissions, or move it away, then run again.`
  }
}

/**
 * `ReferenceFileUnreadable` on the wire.
 *
 * @category errors
 */
export declare namespace ReferenceFileUnreadable {
  export interface Encoded {
    readonly _tag: "ReferenceFileUnreadable"
    readonly file: string
    readonly cause: S.Json
  }
}

/** What stops the references entry: a setting of the process that does not read, a file, or the vault. */
export type OpReferencesFailure = Config.ConfigError | ReferenceFileUnreadable | SecretReferencesError

/** A `secrets` entry that reads this package's `env/op.env`. */
export class OpEnvReferences extends Data.TaggedClass("@beep/infra/SecretProvider::OpEnvReferences")<{
  readonly layer: Layer.Layer<never, OpReferencesFailure, Secrets.SecretsServices>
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
): Effect.fn.Return<
  Record<string, string>,
  Config.ConfigError | ReferenceFileUnreadable,
  FileSystem.FileSystem | Path.Path
> {
  // Alchemy puts the process environment after its secrets entries, so read it directly here.
  const processConfig = ConfigProvider.fromEnv({ preserveEmptyStrings: true })
  const workflow = yield* referenceCI.parse(processConfig)
  if (workflow) return R.empty<string, string>()
  // A variable set in the shell wins over this entry anyway, so 1Password is not asked for it: a stage run by hand
  // with its secret exported needs no 1Password in its profile. Set and empty counts as set: Alchemy keeps an empty
  // variable of the process and ranks it over what 1Password answers, so asking would only be thrown away.
  const unset = yield* Effect.filter(
    names,
    (name) => Config.Redacted(name).pipe(Config.option, Config.map(O.isNone)).parse(processConfig),
    { concurrency: 1 }
  )
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  // A file that is not there holds no reference; one that is there but cannot be read stops the stack, naming it.
  const textOf = (file: string) =>
    fs.readFileString(path.resolve(import.meta.dirname, "..", file)).pipe(
      Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed("")),
      Effect.mapError((cause) => ReferenceFileUnreadable.make({ file, cause }))
    )
  const committed = yield* textOf(opEnvFile)
  const own = yield* textOf(ownEnvFile)
  return referencesIn({ text: `${committed}\n${own}`, names: unset })
})

/** The 1Password layer of the stage being deployed: none when it is asked for nothing. */
const loadReferences = Effect.fn("OpReferences.opEnvReferences")(function* (
  names: (stage: string) => ReadonlyArray<string>
): Effect.fn.Return<
  Layer.Layer<never, SecretReferencesError, Secrets.SecretsServices>,
  Config.ConfigError | ReferenceFileUnreadable,
  Stage | FileSystem.FileSystem | Path.Path
> {
  const stage = yield* Stage
  const references = yield* referencesWanted(names(stage))
  // The library types a provider's failure as unknown. 1Password refusing (not unlocked, a reference it does not
  // know) is named, its own refusal kept as the cause, and Alchemy prints it as the stack's ConfigError.
  if (R.isEmptyRecord(references)) return Layer.empty
  const loaded: Layer.Layer<never, SecretReferencesError, Secrets.SecretsServices> = Layer.catch(
    OnePassword.SecretReferences({ references }).layer,
    (cause) => SecretReferencesError.make({ cause }).pipe(Effect.fail, Layer.effectDiscard)
  )
  return loaded
})

/**
 * The entry for a stack: `names` says which variables a stage reads as secrets.
 *
 * @category secrets
 */
export const opEnvReferences = (names: (stage: string) => ReadonlyArray<string>): OpEnvReferences =>
  new OpEnvReferences({ layer: Layer.unwrap(loadReferences(names)) })
