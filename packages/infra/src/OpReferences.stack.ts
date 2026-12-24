/**
 * Resolves the secret references needed by the selected stage through Alchemy’s 1Password provider.
 * On a workstation the values go directly into stack configuration and stay out of process environment and files.
 *
 * **Details**
 *
 * A workflow obtains its secrets from its GitHub environment and skips this provider. Locally, a setting already
 * present in the environment needs no lookup. A stage that requires no secrets makes no provider request.
 *
 * decision: 2026-11-26-repository-stack-writes-access-lists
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
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import * as OnePassword from "@alchemy.run/1password"
import type * as Secrets from "alchemy/Secrets"
import { Stage } from "alchemy/Stage"

import { mapToError } from "@beep/utils/Errors"

import { opEnvFile, ownEnvFile, referencesIn } from "./OpReferences.rules.ts"
import { inWorkflow } from "./internal/deployment.ts"
import { $I } from "./internal/identity.ts"

/**
 * The vault provider could not load the requested secret references
 *
 * **Details**
 *
 * A refusal from the vault provider, retained as the cause when stack construction stops.
 *
 * @see {@link SecretReferencesError.Encoded} for the `_tag` and `cause` fields
 * @category errors
 */
export class SecretReferencesError extends S.TaggedError<SecretReferencesError, { readonly brand: unique symbol }>(
  $I.id("SecretReferencesError")
)(
  "SecretReferencesError",
  { cause: S.Defect({ includeStack: true }).pipe(S.annotateKey({ description: "The vault provider's failure" })) },
  {
    description: "The vault provider could not load the requested secret references"
  }
) {
  /** The step that failed and what to do, without a reference or a value: the vault's own refusal is the cause. */
  override get message(): string {
    return `1Password did not load the secrets this stage reads by the references in packages/infra/${opEnvFile} and packages/infra/${ownEnvFile}. Unlock the 1Password app and check that each reference names an item it has, or export the variable in the shell, then run again.`
  }

  static readonly is = S.is(this)
}

export declare namespace SecretReferencesError {
  /**
   * The encoded form accepted by the `SecretReferencesError` schema, with `cause`.
   *
   * @see {@link SecretReferencesError} for the schema that checks the `_tag` and `cause` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SecretReferencesError"
    readonly cause: S.Json
  }
}

/**
 * A references file that is there but could not be read
 *
 * **Details**
 *
 * A references file that is there but could not be read. Only a file that is not there counts as absent: one that
 * cannot be read would let a committed reference stand in for the owner's own.
 *
 * @see {@link ReferenceFileUnreadable.Encoded} for fields such as `_tag` and `file`
 * @category errors
 */
export class ReferenceFileUnreadable extends S.TaggedError<ReferenceFileUnreadable, { readonly brand: unique symbol }>(
  $I.id("ReferenceFileUnreadable")
)(
  "ReferenceFileUnreadable",
  {
    file: S.String.pipe(S.annotateKey({ description: "The file, from the package's folder" })),
    cause: S.Defect({ includeStack: true }).pipe(S.annotateKey({ description: "The file system's failure" }))
  },
  {
    description: "A references file that is there but could not be read"
  }
) {
  /** Preserve the file name and platform error when a reference file cannot be read. */
  static readonly mapError = mapToError(
    (file: string) => (cause: PlatformError.PlatformError) => ReferenceFileUnreadable.make({ file, cause })
  )

  /** Which file, and what to do. */
  override get message(): string {
    return `packages/infra/${this.file} is there but could not be read. Fix its permissions, or move it away, then run again.`
  }
}

export declare namespace ReferenceFileUnreadable {
  /**
   * The encoded form accepted by the `ReferenceFileUnreadable` schema, with `file`, `cause`.
   *
   * @see {@link ReferenceFileUnreadable} for the schema that checks fields such as `_tag` and `file`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ReferenceFileUnreadable"
    readonly file: string
    readonly cause: S.Json
  }
}

/**
 * What stops the references entry: a setting of the process that does not read, a file, or the vault.
 *
 * @category models
 */
export type OpReferencesFailure = Config.ConfigError | ReferenceFileUnreadable | SecretReferencesError

/**
 * A `secrets` entry that reads this package's `env/op.env`.
 *
 * @category models
 */
// literal-case: the existing Alchemy secret provider identity
export class OpEnvReferences extends Data.TaggedClass("@beep/infra/SecretProvider::OpEnvReferences")<{
  readonly layer: Layer.Layer<never, OpReferencesFailure, Secrets.SecretsServices>
}> {}

/**
 * The references to ask 1Password for: none in a workflow, none for a variable the process already holds, none when
 * neither file is there, else the ones `op.env` and the owner's own `op.env.local` give for these names.
 *
 * @category programs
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
  const workflow = yield* inWorkflow.parse(processConfig)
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
      ReferenceFileUnreadable.mapError(file)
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
 * @category constructors
 */
export const opEnvReferences = (names: (stage: string) => ReadonlyArray<string>): OpEnvReferences =>
  new OpEnvReferences({ layer: Layer.unwrap(loadReferences(names)) })
