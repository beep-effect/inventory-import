/**
 * Upload, list, download and remove GitHub Actions artifacts.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import type * as Path from "effect/Path"
import * as P from "effect/Predicate"
import type * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import type * as HttpClient from "effect/http/HttpClient"
import type * as ChildProcess from "effect/process/ChildProcess"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { LiteralKit } from "@beep/schema/LiteralKit"
import * as O from "@beep/utils/Option"

import { BackendFailureFields } from "./ActionCache.service.ts"
import type { ActionEnvironment } from "./ActionEnvironment.service.ts"
import type { BlobTransferError, FileBlobTransfer } from "./BlobTransfer.errors.ts"
import type { BackendIds } from "./internal/actionsResults.ts"
import { misconfiguredDetail, resultsBackend } from "./internal/actionsResults.ts"
import { unzipCommand, zipCommand, zipManifest } from "./internal/archiveCommands.ts"
import { azureFileTransfer } from "./internal/azureBlob.ts"
import { digestFileHex } from "./internal/digest.ts"
import { $I } from "./internal/identity.ts"
import { detailText, framed, statusText } from "./internal/messageText.ts"
import type { RunnerServiceRequirements } from "./internal/runnerServices.ts"
import { runnerServices } from "./internal/runnerServices.ts"
import { spawnOnce } from "./internal/spawn.ts"
import { unstubbed } from "./internal/testDouble.ts"
import type { TwirpResult } from "./internal/twirp.ts"
import { CONFLICT, field, isOk, stringField, twirpCall, twirpFailureFields } from "./internal/twirp.ts"

const QuotedPath = S.fromJsonString(S.String).pipe(
  $I.annotate("QuotedPath", { description: "A path written as a JSON string, to quote it in a message" })
)

const Trimmed = S.String.pipe(
  S.decode(SchemaTransformation.trim()),
  $I.annotate("Trimmed", { description: "An archiver's complaint without its edge whitespace." })
)

const trimEdges = (text: string): string => A.join(A.getSomes([S.decodeOption(Trimmed)(text)]), "")

/**
 * Why an artifact call failed.
 *
 * **Details**
 *
 * `Misconfigured`: the results backend is not reachable from here (see {@link Artifact}). `Unreachable`: it could
 * not be contacted, or answered with something that is not a Twirp body. `Refused`: it answered, unhappily;
 * re-uploading a name that already exists in the run is the common case. `NotFound`: no artifact by that name or id
 * exists in this run. `ArchiveFailed`: `zip` would not pack or unpack the files. `TransferFailed`: the archive itself
 * did not move. `InvalidOptions`: the call cannot be made as asked.
 *
 * **Example** (Recognise a missing artifact)
 *
 * ```ts
 * import { ArtifactErrorReason } from "@beep/github-actions/Artifact"
 *
 * ArtifactErrorReason.is.NotFound("NotFound") // => true
 * ```
 *
 * @see {@link ArtifactErrorReason.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ArtifactErrorReason = LiteralKit([
  "Misconfigured",
  "Unreachable",
  "Refused",
  "NotFound",
  "ArchiveFailed",
  "TransferFailed",
  "InvalidOptions"
]).pipe($I.annotate("ArtifactErrorReason", { description: "Why an artifact call failed." }))

export type ArtifactErrorReason = typeof ArtifactErrorReason.Type

export declare namespace ArtifactErrorReason {
  /**
   * {@link ArtifactErrorReason} as it is encoded.
   *
   * @see {@link ArtifactErrorReason} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | "Misconfigured"
    | "Unreachable"
    | "Refused"
    | "NotFound"
    | "ArchiveFailed"
    | "TransferFailed"
    | "InvalidOptions"
}

/**
 * Raised when an artifact cannot be uploaded, listed, downloaded or removed.
 *
 * **Example** (Describe a missing artifact)
 *
 * ```ts
 * import { ArtifactError } from "@beep/github-actions/Artifact"
 *
 * ArtifactError.make({ reason: "NotFound", artifact: "logs" }).message // => "No artifact \"logs\" exists in this run"
 * ```
 *
 * @see {@link ArtifactError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class ArtifactError extends S.TaggedError<ArtifactError, { readonly brand: unique symbol }>(
  $I.id("ArtifactError")
)(
  "ArtifactError",
  {
    reason: ArtifactErrorReason.pipe(
      S.annotateKey({
        description:
          "`Misconfigured`: the results backend is not reachable from here (see Artifact). `Unreachable`: it could not be contacted, or answered with something that is not a Twirp body. `Refused`: it answered, unhappily; re-uploading a name that already exists in the run is the common case. `NotFound`: no artifact by that name or id exists in this run. `ArchiveFailed`: `zip` would not pack or unpack the files. `TransferFailed`: the archive itself did not move. `InvalidOptions`: the call cannot be made as asked."
      })
    ),
    artifact: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The artifact's name or id. A stable identifier, never a value." })
    ),
    stderr: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "`zip`'s own complaint, which is the only useful part of an archive failure."
      })
    ),
    ...BackendFailureFields.fields
  },
  { description: "Raised when an artifact cannot be uploaded, listed, downloaded or removed." }
) {
  /**
   * Guards whether an unknown value is an {@link ArtifactError}.
   *
   * @category predicates
   */
  static readonly is = S.is(this)

  /**
   * Explains the artifact failure with the available identifier, status and diagnostic details.
   *
   * **Example** (Read an artifact diagnostic)
   *
   * ```ts
   * import { ArtifactError } from "@beep/github-actions/Artifact"
   *
   * ArtifactError.make({ reason: "Refused", artifact: "logs", status: 409 }).message
   * // => "The artifact service refused \"logs\" with status 409"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    const about = framed({ prefix: ' "', closing: '"' })(this.artifact)
    const detail = detailText(this.detail)
    return ArtifactErrorReason.match(this.reason, {
      Misconfigured: () => `The artifact service is not reachable from here${detail}`,
      Unreachable: () => `The artifact service could not be reached${detail}`,
      Refused: () => `The artifact service refused${about}${statusText(this.status)}${detail}`,
      NotFound: () => `No artifact${about} exists in this run`,
      ArchiveFailed: () => `The artifact archive could not be built or extracted${about}${detailText(this.stderr)}`,
      TransferFailed: () => `The artifact archive did not transfer${about}`,
      InvalidOptions: () => `The artifact call cannot be made as asked${detail}`
    })
  }
}

export declare namespace ArtifactError {
  /**
   * {@link ArtifactError} as it is encoded.
   *
   * @see {@link ArtifactError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ArtifactError"
    readonly reason: ArtifactErrorReason.Encoded
    readonly artifact?: string
    readonly status?: number
    readonly detail?: string
    readonly stderr?: string
    readonly cause?: S.Json
  }
}

/**
 * One artifact, as the backend describes it.
 *
 * **Example** (Decode an artifact listing row)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 *
 * import { ArtifactItem } from "@beep/github-actions/Artifact"
 *
 * const item = S.decodeEffect(ArtifactItem)({ id: 42, name: "logs", size: 128 })
 * Effect.runSync(item).name // => "logs"
 * ```
 *
 * @see {@link ArtifactItem.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ArtifactItem extends S.Opaque<ArtifactItem, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The database id, which is what `download` takes. */
    id: S.Finite.pipe(S.annotateKey({ description: "The database id, which is what download takes." })),
    /** The name the artifact was uploaded under. */
    name: S.String.pipe(S.annotateKey({ description: "The name the artifact was uploaded under." })),
    /** The size of the stored zip, in bytes. */
    size: S.Finite.pipe(S.annotateKey({ description: "The size of the stored zip, in bytes." })),
    /** When it was created, ISO-8601, when the backend says. */
    createdAt: S.String.pipe(
      S.UndefinedOr,
      S.optionalKey,
      S.annotateKey({ description: "When it was created, ISO-8601, when the backend says." })
    )
  }).pipe($I.annotate("ArtifactItem", { description: "One artifact, as the backend describes it." }))
) {}

export declare namespace ArtifactItem {
  /**
   * {@link ArtifactItem} as it is encoded.
   *
   * @see {@link ArtifactItem} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id: number
    readonly name: string
    readonly size: number
    readonly createdAt?: string | undefined
  }
}

/**
 * Plain-object options for artifact retention and compression.
 *
 * **Details**
 *
 * This boundary struct preserves plain objects and rejects explicit undefined fields. Schema decoding requires finite
 * numbers; the upload operation also validates positive retention and expiration range, and still clamps infinite
 * compression. Defaults are applied by the operation rather than added during schema decoding.
 *
 * **Example** (Validate upload options)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { UploadOptions } from "@beep/github-actions/Artifact"
 *
 * S.is(UploadOptions)({ retentionDays: 7, compressionLevel: 6 }) // => true
 * ```
 *
 * @see {@link UploadOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadOptions extends S.Opaque<UploadOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    /**
     * How long to keep it, in days.
     *
     * **Details**
     *
     * Bounded by the repository's own retention setting; omitted means the repository default. Zero or negative fails
     * as `InvalidOptions` rather than being silently corrected, because "remove it immediately" and "keep it for the
     * default period" are too far apart to guess between.
     */
    retentionDays: S.optionalKey(S.Finite).pipe(
      S.annotateKey({
        description: "Positive finite retention in days; omitted uses the repository default."
      })
    ),
    /**
     * The zlib level, 0 to 9, defaulting to 6 as `@actions/artifact` does.
     *
     * **Details**
     *
     * Out-of-range values are clamped. On Windows the level maps onto .NET's `CompressionLevel`: `0` is
     * `NoCompression`, `1..3` `Fastest`, `4..8` `Optimal`, `9` `SmallestSize`.
     */
    compressionLevel: S.optionalKey(S.Finite).pipe(
      S.annotateKey({
        description: "The zlib level, clamped to 0 to 9; omitted defaults to 6."
      })
    )
  }).pipe($I.annotate("UploadOptions", { description: "Plain-object options for artifact retention and compression." }))
) {}

export declare namespace UploadOptions {
  /**
   * {@link UploadOptions} as it is encoded.
   *
   * @see {@link UploadOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly retentionDays?: number
    readonly compressionLevel?: number
  }
}

/**
 * What an upload produced: the new artifact's database id and the size of its zip.
 *
 * **Example** (Admit an upload result)
 *
 * ```ts
 * import { UploadResult } from "@beep/github-actions/Artifact"
 *
 * UploadResult.make({ id: 4242, size: 128 }).id // => 4242
 * ```
 *
 * @see {@link UploadResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UploadResult extends S.Opaque<UploadResult, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The new artifact's database id, which `download` takes. */
    id: S.Finite.pipe(S.annotateKey({ description: "The new artifact's database id, which download takes." })),
    /** The size of the uploaded zip, in bytes. */
    size: S.Finite.pipe(S.annotateKey({ description: "The size of the uploaded zip, in bytes." }))
  }).pipe(
    $I.annotate("UploadResult", {
      description: "What an upload produced: the new artifact's database id and the size of its zip."
    })
  )
) {}

export declare namespace UploadResult {
  /**
   * {@link UploadResult} as it is encoded.
   *
   * @see {@link UploadResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id: number
    readonly size: number
  }
}

/**
 * Plain-object options specifying where an artifact download lands.
 *
 * **Example** (Validate a download destination)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { DownloadOptions } from "@beep/github-actions/Artifact"
 *
 * S.is(DownloadOptions)({ path: "/work/output" }) // => true
 * ```
 *
 * @see {@link DownloadOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DownloadOptions extends S.Opaque<DownloadOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The destination directory. A fresh temporary directory when omitted. */
    path: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Destination directory; omitted creates a fresh temporary directory."
      })
    )
  }).pipe(
    $I.annotate("DownloadOptions", {
      description: "Plain-object options specifying where an artifact download lands."
    })
  )
) {}

export declare namespace DownloadOptions {
  /**
   * {@link DownloadOptions} as it is encoded.
   *
   * @see {@link DownloadOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly path?: string
  }
}

/**
 * The plain-object result naming an artifact's extraction directory.
 *
 * **Example** (Validate a download result)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { DownloadResult } from "@beep/github-actions/Artifact"
 *
 * S.is(DownloadResult)({ downloadPath: "/work/output" }) // => true
 * ```
 *
 * @see {@link DownloadResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DownloadResult extends S.Opaque<DownloadResult, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The directory the artifact's contents were extracted into. */
    downloadPath: S.String.pipe(
      S.annotateKey({
        description: "The directory the artifact's contents were extracted into."
      })
    )
  }).pipe(
    $I.annotate("DownloadResult", {
      description: "The plain-object result naming an artifact's extraction directory."
    })
  )
) {}

export declare namespace DownloadResult {
  /**
   * {@link DownloadResult} as it is encoded.
   *
   * @see {@link DownloadResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly downloadPath: string
  }
}

/**
 * The id of an artifact that remove removed.
 *
 * **Example** (Admit a removal result)
 *
 * ```ts
 * import { ArtifactRef } from "@beep/github-actions/Artifact"
 *
 * ArtifactRef.make({ id: 11 }).id // => 11
 * ```
 *
 * @see {@link ArtifactRef.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ArtifactRef extends S.Opaque<ArtifactRef, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The removed artifact's database id. */
    id: S.Finite.pipe(S.annotateKey({ description: "The removed artifact's database id." }))
  }).pipe($I.annotate("ArtifactRef", { description: "The id of an artifact that remove removed." }))
) {}

export declare namespace ArtifactRef {
  /**
   * {@link ArtifactRef} as it is encoded.
   *
   * @see {@link ArtifactRef} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id: number
  }
}

/**
 * The members of the {@link Artifact} service: upload, list, get, download and remove, each failing with
 * {@link ArtifactError}.
 *
 * **Gotchas**
 *
 * Backend ids come from the runtime token's scope claim, so a token without one fails as a workflow misconfiguration
 * rather than a call failure. A path holding a line break is rejected on every platform: the same upload must not
 * succeed on one runner and fail on another. An artifact-name conflict is a failure, unlike an immutable-cache race: a
 * run owns one artifact per name.
 *
 * @category services
 */
export interface ArtifactShape {
  /**
   * Download an artifact by id and unzip it. Answers with where it landed.
   *
   * **Details**
   *
   * Data-first `download(artifactId, options)`; data-last `download(options)(artifactId)`.
   */
  readonly download: {
    /**
     * Data-first: the artifact id and where to put it.
     *
     * **Example** (Download an artifact into a directory)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ArtifactShape } from "@beep/github-actions/Artifact"
     * import { Artifact } from "@beep/github-actions/Artifact"
     *
     * const program = Effect.flatMap(Artifact, (artifacts: ArtifactShape) =>
     *   artifacts.download(42, { path: "/work/output" })
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: number, options: DownloadOptions.Encoded): Effect.Effect<DownloadResult, ArtifactError>
    /**
     * Data-last: where to put it, giving a function of the artifact id.
     *
     * **Example** (Download an artifact in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ArtifactShape } from "@beep/github-actions/Artifact"
     * import { Artifact } from "@beep/github-actions/Artifact"
     *
     * const program = Effect.flatMap(Artifact, (artifacts: ArtifactShape) => artifacts.download({})(42))
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: DownloadOptions.Encoded): (self: number) => Effect.Effect<DownloadResult, ArtifactError>
  }
  /** One artifact by name, or nothing: absent is not a failure. */
  readonly get: (name: string) => Effect.Effect<O.Option<ArtifactItem>, ArtifactError>
  /** Every artifact in the current run. */
  readonly list: Effect.Effect<ReadonlyArray<ArtifactItem>, ArtifactError>
  /** Remove an artifact by name, answering with the id that is now gone. */
  readonly remove: (name: string) => Effect.Effect<ArtifactRef, ArtifactError>
  /**
   * Zip `files` (paths under `rootDirectory`) and upload them under `name`.
   *
   * **Details**
   *
   * Entries are stored relative to `rootDirectory`, so what a later download extracts is the layout the caller meant
   * rather than its absolute path on whichever runner produced it. A name already used in this run is refused by the
   * backend: artifacts are immutable within a run. Data-first `upload(name, files, rootDirectory, options)`;
   * data-last `upload(files, rootDirectory, options)(name)`.
   */
  readonly upload: {
    /**
     * Data-first: the name, the files, their root and how to pack them.
     *
     * **Example** (Upload a build log)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ArtifactShape } from "@beep/github-actions/Artifact"
     * import { Artifact } from "@beep/github-actions/Artifact"
     *
     * const program = Effect.flatMap(Artifact, (artifacts: ArtifactShape) =>
     *   artifacts.upload("logs", ["/tmp/build/log.txt"], "/tmp/build", {})
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      files: ReadonlyArray<string>,
      rootDirectory: string,
      options: UploadOptions.Encoded
    ): Effect.Effect<UploadResult, ArtifactError>
    /**
     * Data-last: the files, their root and how to pack them, giving a function of the name.
     *
     * **Example** (Upload a build log in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ArtifactShape } from "@beep/github-actions/Artifact"
     * import { Artifact } from "@beep/github-actions/Artifact"
     *
     * const program = Effect.flatMap(Artifact, (artifacts: ArtifactShape) =>
     *   artifacts.upload(["/tmp/build/log.txt"], "/tmp/build", { retentionDays: 7 })("logs")
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      files: ReadonlyArray<string>,
      rootDirectory: string,
      options: UploadOptions.Encoded
    ): (self: string) => Effect.Effect<UploadResult, ArtifactError>
  }
}

const SERVICE = "github.actions.results.api.v1.ArtifactService"

/**
 * `CreateArtifact`'s `version` field.
 *
 * **Gotchas**
 *
 * `7`, read off `actions/toolkit`'s own upload path. It is a *protocol* version, unrelated to the `v4` in
 * `actions/upload-artifact@v4`, and guessing it from the action's major version (which is the obvious guess) produces
 * a create the backend rejects.
 */
const ARTIFACT_VERSION = 7

const DEFAULT_COMPRESSION = 6

const DAY_MILLIS = 86_400_000

const numberAt: {
  (self: unknown, name: string): number
  (name: string): (self: unknown) => number
} = dual(2, (row: unknown, name: string): number => {
  const text = stringField(row, name)
  return P.isString(text) ? Number(text) : 0
})

const toItem = Effect.fnUntraced(function* (row: unknown): Effect.fn.Return<ArtifactItem, S.SchemaError> {
  const name = stringField(row, "name")
  return yield* S.decodeEffect(ArtifactItem)({
    id: numberAt(row, "databaseId"),
    name: P.isString(name) ? name : "",
    size: numberAt(row, "size"),
    ...O.getSomesStruct({ createdAt: O.fromUndefinedOr(stringField(row, "createdAt")) })
  })
})

const hasLineBreak = P.or(Str.includes("\n"), Str.includes("\r"))

interface Backend {
  readonly baseUrl: string
  readonly ids: BackendIds
  readonly token: Redacted.Redacted<string>
}

const make = Effect.fn("make")(function* (
  transfer: FileBlobTransfer
): Effect.fn.Return<ArtifactShape, never, RunnerServiceRequirements> {
  const { http, fs, path, spawner, env, windows } = yield* runnerServices

  const backend = (artifact: string): Effect.Effect<Backend, ArtifactError> =>
    resultsBackend(env).pipe(
      Effect.mapError((name) =>
        ArtifactError.make({
          reason: "Misconfigured",
          artifact,
          detail: misconfiguredDetail(name, "artifact service")
        })
      ),
      Effect.flatMap((resolved) =>
        Result.match(resolved.backendIds, {
          onFailure: (detail) => Effect.fail(ArtifactError.make({ reason: "Misconfigured", artifact, detail })),
          onSuccess: (ids) => Effect.succeed({ baseUrl: resolved.baseUrl, token: resolved.token, ids })
        })
      )
    )

  const call: {
    (self: string, body: Record<string, unknown>, artifact: string): Effect.Effect<TwirpResult<unknown>, ArtifactError>
    (
      body: Record<string, unknown>,
      artifact: string
    ): (self: string) => Effect.Effect<TwirpResult<unknown>, ArtifactError>
  } = dual(
    3,
    Effect.fn("call")(function* (
      method: string,
      body: Record<string, unknown>,
      artifact: string
    ): Effect.fn.Return<TwirpResult<unknown>, ArtifactError> {
      const { baseUrl, ids, token } = yield* backend(artifact)
      return yield* twirpCall({
        http,
        baseUrl,
        service: SERVICE,
        token,
        method,
        body: {
          workflowRunBackendId: ids.workflowRunBackendId,
          workflowJobRunBackendId: ids.workflowJobRunBackendId,
          ...body
        }
      }).pipe(Effect.mapError((failure) => ArtifactError.make({ ...twirpFailureFields(failure), artifact })))
    })
  )

  const listAll = Effect.fnUntraced(function* (
    artifact: string
  ): Effect.fn.Return<ReadonlyArray<ArtifactItem>, ArtifactError> {
    const answer = yield* call("ListArtifacts", {}, artifact)
    if (answer === CONFLICT) {
      return A.empty()
    }
    const rows = field(answer, "artifacts")
    return A.isArray(rows)
      ? yield* Effect.forEach(rows, toItem, { concurrency: 1 }).pipe(
          Effect.mapError((cause) =>
            ArtifactError.make({
              ...twirpFailureFields({ method: "ListArtifacts", kind: "Malformed", cause }),
              artifact
            })
          )
        )
      : A.empty()
  })

  const archive: {
    (self: ChildProcess.Command, artifact: string): Effect.Effect<void, ArtifactError>
    (artifact: string): (self: ChildProcess.Command) => Effect.Effect<void, ArtifactError>
  } = dual(
    2,
    Effect.fn("archive")(function* (
      command: ChildProcess.Command,
      artifact: string
    ): Effect.fn.Return<void, ArtifactError> {
      const { output, code } = yield* spawnOnce(spawner, command).pipe(
        Effect.mapError((cause) => ArtifactError.make({ reason: "ArchiveFailed", artifact, cause }))
      )
      if (code !== 0) {
        return yield* ArtifactError.make({ reason: "ArchiveFailed", artifact, stderr: trimEdges(output) })
      }
    })
  )

  const scratch: {
    <A>(self: string, use: (directory: string) => Effect.Effect<A, ArtifactError>): Effect.Effect<A, ArtifactError>
    <A>(use: (directory: string) => Effect.Effect<A, ArtifactError>): (self: string) => Effect.Effect<A, ArtifactError>
  } = dual(
    2,
    <A>(
      artifact: string,
      use: (directory: string) => Effect.Effect<A, ArtifactError>
    ): Effect.Effect<A, ArtifactError> =>
      Effect.acquireUseRelease(
        fs
          .makeTempDirectory({ prefix: "effected-artifact-" })
          .pipe(Effect.mapError((cause) => ArtifactError.make({ reason: "ArchiveFailed", artifact, cause }))),
        use,
        (directory) =>
          Effect.ignore(fs.remove(directory, { recursive: true, force: true }), {
            log: "Debug",
            message: "The artifact scratch directory could not be removed; nothing the caller asked for is lost"
          })
      )
  )

  // The SHA-256 the backend finalizes against, over the stored zip and streamed rather than read: an artifact is the
  // one payload in this package with no upper bound on size, and a runner has roughly seven gigabytes of memory for
  // everything.
  const digestOf: {
    (self: string, artifact: string): Effect.Effect<string, ArtifactError>
    (artifact: string): (self: string) => Effect.Effect<string, ArtifactError>
  } = dual(2, (file: string, artifact: string): Effect.Effect<string, ArtifactError> =>
    digestFileHex(fs, file, "sha256").pipe(
      Effect.mapError((cause) => ArtifactError.make({ reason: "ArchiveFailed", artifact, cause }))
    )
  )

  const moved = (artifact: string) =>
    Effect.mapError((cause: BlobTransferError) => ArtifactError.make({ reason: "TransferFailed", artifact, cause }))

  const zip: {
    (
      self: ReadonlyArray<string>,
      root: string,
      destination: string,
      level: number,
      artifact: string
    ): Effect.Effect<void, ArtifactError>
    (
      root: string,
      destination: string,
      level: number,
      artifact: string
    ): (self: ReadonlyArray<string>) => Effect.Effect<void, ArtifactError>
  } = dual(
    5,
    Effect.fn("zip")(function* (
      files: ReadonlyArray<string>,
      root: string,
      destination: string,
      level: number,
      artifact: string
    ): Effect.fn.Return<void, ArtifactError> {
      // Stored relative to `rootDirectory`: `zip` records the paths exactly as given, and the Windows script states
      // each entry name explicitly from the same relative path, so the two archives have one structure, and absolute
      // inputs would extract into a tree named after the runner that produced them.
      const relative = A.map(files, (file) => path.relative(root, file))
      const unrepresentable = A.findFirst(relative, hasLineBreak)
      if (O.isSome(unrepresentable)) {
        const quoted = yield* S.encodeEffect(QuotedPath)(unrepresentable.value).pipe(
          Effect.mapError((cause) => ArtifactError.make({ reason: "InvalidOptions", artifact, cause }))
        )
        return yield* ArtifactError.make({
          reason: "InvalidOptions",
          artifact,
          detail: `a file path may not contain a line break: ${quoted}`
        })
      }
      // Beside the archive inside the scratch directory, so `scratch`'s release removes it with the zip.
      // `writeFileString` is UTF-8 with no BOM, which is what `File.ReadAllLines` needs to read the first path intact.
      const manifest = path.join(path.dirname(destination), "artifact.manifest")
      if (windows) {
        yield* fs
          .writeFileString(manifest, zipManifest(relative))
          .pipe(Effect.mapError((cause) => ArtifactError.make({ reason: "ArchiveFailed", artifact, cause })))
      }
      yield* archive(zipCommand({ windows, root, files: relative, manifest, destination, level }), artifact)
    })
  )

  // One spelling with ToolInstaller.extractZip: the Windows half must use the overwrite overload, or a download into a
  // non-empty path fails with an empty stderr.
  const unzip: {
    (self: string, destination: string, artifact: string): Effect.Effect<void, ArtifactError>
    (destination: string, artifact: string): (self: string) => Effect.Effect<void, ArtifactError>
  } = dual(3, (source: string, destination: string, artifact: string): Effect.Effect<void, ArtifactError> =>
    archive(unzipCommand({ windows, source, destination }), artifact)
  )

  const retentionExpiry: {
    (self: string, retentionDays: number | undefined): Effect.Effect<O.Option<DateTime.Utc>, ArtifactError>
    (retentionDays: number | undefined): (self: string) => Effect.Effect<O.Option<DateTime.Utc>, ArtifactError>
  } = dual(
    2,
    Effect.fnUntraced(function* (
      name: string,
      retentionDays: number | undefined
    ): Effect.fn.Return<O.Option<DateTime.Utc>, ArtifactError> {
      if (P.isUndefined(retentionDays)) {
        return O.none()
      }
      if (!S.is(S.Finite)(retentionDays) || retentionDays <= 0) {
        return yield* ArtifactError.make({
          reason: "InvalidOptions",
          artifact: name,
          detail: "retentionDays must be positive and finite; omit it to use the repository default"
        })
      }
      const expiresAt = DateTime.make((yield* Clock.currentTimeMillis) + retentionDays * DAY_MILLIS)
      if (O.isNone(expiresAt)) {
        return yield* ArtifactError.make({
          reason: "InvalidOptions",
          artifact: name,
          detail: "retentionDays must produce a representable expiration"
        })
      }
      return expiresAt
    })
  )

  const uploadPacked: {
    (self: string, packed: string, expiresAt: O.Option<DateTime.Utc>): Effect.Effect<UploadResult, ArtifactError>
    (packed: string, expiresAt: O.Option<DateTime.Utc>): (self: string) => Effect.Effect<UploadResult, ArtifactError>
  } = dual(
    3,
    Effect.fnUntraced(function* (
      name: string,
      packed: string,
      expiresAt: O.Option<DateTime.Utc>
    ): Effect.fn.Return<UploadResult, ArtifactError> {
      const created = yield* call(
        "CreateArtifact",
        { name, version: ARTIFACT_VERSION, mimeType: "application/zip" },
        name
      )
      if (created === CONFLICT || !isOk(created)) {
        return yield* ArtifactError.make({
          reason: "Refused",
          artifact: name,
          detail: "an artifact with this name already exists in this run"
        })
      }
      const url = stringField(created, "signedUploadUrl")
      if (P.isUndefined(url)) {
        return yield* ArtifactError.make({
          reason: "Refused",
          artifact: name,
          detail: "CreateArtifact returned no upload url"
        })
      }
      yield* transfer.uploadFile(url, packed).pipe(moved(name))
      const size = yield* fs
        .stat(packed)
        .pipe(Effect.mapError((cause) => ArtifactError.make({ reason: "ArchiveFailed", artifact: name, cause })))
      const digest = yield* digestOf(packed, name)
      const finalized = yield* call(
        "FinalizeArtifact",
        {
          name,
          size: String(size.size),
          hash: `sha256:${digest}`,
          ...O.getSomesStruct({ expiresAt: O.map(expiresAt, DateTime.formatIso) })
        },
        name
      )
      if (finalized === CONFLICT || !isOk(finalized)) {
        return yield* ArtifactError.make({
          reason: "Refused",
          artifact: name,
          detail: "FinalizeArtifact did not confirm the upload"
        })
      }
      return yield* S.decodeEffect(UploadResult)({
        id: numberAt(finalized, "artifactId"),
        size: Number(size.size)
      }).pipe(
        Effect.mapError((cause) =>
          ArtifactError.make({
            ...twirpFailureFields({ method: "FinalizeArtifact", kind: "Malformed", cause }),
            artifact: name
          })
        )
      )
    })
  )

  const upload: ArtifactShape["upload"] = dual(
    4,
    Effect.fn("Artifact.upload")(function* (
      name: string,
      files: ReadonlyArray<string>,
      rootDirectory: string,
      options: UploadOptions.Encoded
    ): Effect.fn.Return<UploadResult, ArtifactError> {
      if (!A.isReadonlyArrayNonEmpty(files)) {
        return yield* ArtifactError.make({
          reason: "InvalidOptions",
          artifact: name,
          detail: "no files were given to upload"
        })
      }
      const expiresAt = yield* retentionExpiry(name, options.retentionDays)
      const level = options.compressionLevel
      if (P.isNumber(level) && Num.Equivalence(level, Number.NaN)) {
        return yield* ArtifactError.make({
          reason: "InvalidOptions",
          artifact: name,
          detail: "compressionLevel must not be NaN"
        })
      }
      return yield* scratch(
        name,
        Effect.fnUntraced(function* (directory: string): Effect.fn.Return<UploadResult, ArtifactError> {
          const packed = path.join(directory, "artifact.zip")
          yield* zip(files, rootDirectory, packed, P.isNumber(level) ? level : DEFAULT_COMPRESSION, name)
          return yield* uploadPacked(name, packed, expiresAt)
        })
      )
    })
  )

  const list: ArtifactShape["list"] = Effect.suspend(
    Effect.fn("Artifact.list")(function* (): Effect.fn.Return<ReadonlyArray<ArtifactItem>, ArtifactError> {
      return yield* listAll("*")
    })
  )

  const get: ArtifactShape["get"] = Effect.fn("Artifact.get")(function* (
    name: string
  ): Effect.fn.Return<O.Option<ArtifactItem>, ArtifactError> {
    const all = yield* listAll(name)
    return A.findFirst(all, (item) => item.name === name)
  })

  const download: ArtifactShape["download"] = dual(
    2,
    Effect.fn("Artifact.download")(function* (
      artifactId: number,
      options: DownloadOptions.Encoded
    ): Effect.fn.Return<DownloadResult, ArtifactError> {
      const label = String(artifactId)
      // The signed-url RPC takes a NAME, and a caller holds an id, so the listing is how the two are reconciled, not
      // an extra round trip that could be optimized away.
      const all = yield* listAll(label)
      const found = yield* Effect.fromOption(
        A.findFirst(all, (item) => item.id === artifactId),
        () => ArtifactError.make({ reason: "NotFound", artifact: label })
      )
      const signed = yield* call("GetSignedArtifactURL", { name: found.name }, label)
      const url = signed === CONFLICT ? O.none<string>() : O.fromUndefinedOr(stringField(signed, "signedUrl"))
      if (O.isNone(url)) {
        return yield* ArtifactError.make({
          reason: "Refused",
          artifact: label,
          detail: "GetSignedArtifactURL returned no url"
        })
      }
      const destination = options.path
      const downloadPath = P.isString(destination)
        ? yield* fs.makeDirectory(destination, { recursive: true }).pipe(
            Effect.as(destination),
            Effect.mapError((cause) => ArtifactError.make({ reason: "ArchiveFailed", artifact: label, cause }))
          )
        : yield* fs
            .makeTempDirectory({ prefix: "effected-artifact-download-" })
            .pipe(Effect.mapError((cause) => ArtifactError.make({ reason: "ArchiveFailed", artifact: label, cause })))
      yield* scratch(
        label,
        Effect.fnUntraced(function* (directory: string): Effect.fn.Return<void, ArtifactError> {
          const packed = path.join(directory, "artifact.zip")
          yield* transfer.downloadToFile(url.value, packed).pipe(moved(label))
          yield* unzip(packed, downloadPath, label)
        })
      )
      return DownloadResult.make({ downloadPath })
    })
  )

  const remove: ArtifactShape["remove"] = Effect.fn("Artifact.remove")(function* (
    name: string
  ): Effect.fn.Return<ArtifactRef, ArtifactError> {
    const all = yield* listAll(name)
    const found = yield* Effect.fromOption(
      A.findFirst(all, (item) => item.name === name),
      () => ArtifactError.make({ reason: "NotFound", artifact: name })
    )
    const removed = yield* call("DeleteArtifact", { name }, name)
    if (removed === CONFLICT || !isOk(removed)) {
      return yield* ArtifactError.make({
        reason: "Refused",
        artifact: name,
        detail: "DeleteArtifact did not confirm"
      })
    }
    const id = stringField(removed, "artifactId")
    return yield* S.decodeEffect(ArtifactRef)({
      id: P.isString(id) ? Number(id) : found.id
    }).pipe(
      Effect.mapError((cause) =>
        ArtifactError.make({
          ...twirpFailureFields({ method: "DeleteArtifact", kind: "Malformed", cause }),
          artifact: name
        })
      )
    )
  })

  return { download, get, list, remove, upload }
})

const dies = unstubbed("Artifact.makeTest")

const unstubbedMembers: ArtifactShape = {
  upload: dual(
    4,
    (
      _name: string,
      _files: ReadonlyArray<string>,
      _rootDirectory: string,
      _options: UploadOptions.Encoded
    ): Effect.Effect<UploadResult, ArtifactError> => dies("upload")
  ),
  list: Effect.suspend(() => dies("list")),
  get: () => dies("get"),
  download: dual(
    2,
    (_artifactId: number, _options: DownloadOptions.Encoded): Effect.Effect<DownloadResult, ArtifactError> =>
      dies("download")
  ),
  remove: () => dies("remove")
}

/**
 * Upload, list, download and remove GitHub Actions artifacts.
 *
 * **Details**
 *
 * Speaks the artifact **Twirp v2** protocol at `ACTIONS_RESULTS_URL`, which answers with a pre-signed Azure blob url
 * for the zip. No `@actions/artifact` dependency.
 *
 * **Gotchas**
 *
 * **Only reachable from a `uses:` step**, like `ActionCache`: the two variables it needs are injected into action
 * execution contexts and not into `run:` shell steps. The `Actions.Results` scope inside the runtime token is a third
 * thing that can be absent, and it is reported as `Misconfigured` for the same reason.
 *
 * **This surface is provisional.** It has not yet been shaped by a real call site, so it may be reworked once a
 * consumer adopts it. It covers the current run only: there is no cross-run lookup, and adding one later would be
 * additive.
 *
 * **Example** (Upload a build log as an artifact)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import type { ArtifactShape } from "@beep/github-actions/Artifact"
 * import { Artifact } from "@beep/github-actions/Artifact"
 *
 * const program = Effect.flatMap(Artifact, (artifacts: ArtifactShape) =>
 *   artifacts.upload("logs", ["/tmp/build/log.txt"], "/tmp/build", {})
 * )
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category services
 */
export class Artifact extends Context.Service<Artifact, ArtifactShape>()($I.id("Artifact")) {
  /**
   * The service, over the real Azure client and the real `zip`.
   *
   * **Example** (Inspect the live artifact layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { Artifact } from "@beep/github-actions/Artifact"
   *
   * Layer.isLayer(Artifact.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<
    Artifact,
    never,
    | ActionEnvironment
    | HttpClient.HttpClient
    | FileSystem.FileSystem
    | Path.Path
    | ChildProcessSpawner.ChildProcessSpawner
  > = Layer.effect(Artifact, make(azureFileTransfer).pipe(Effect.map((shape) => Artifact.of(shape))))

  /**
   * The service, over a supplied transport.
   *
   * **Details**
   *
   * The protocol, the zip, the digest and the conflict handling are what this package owns; the pre-signed `PUT` is
   * not. Supplying the transport is what lets a test exercise all of the first group without the second.
   *
   * A parameterized layer factory mints a fresh layer per call and layers memoize by reference: bind it to a `const`
   * rather than calling it at each composition site.
   *
   * **Example** (Bind an artifact layer to a supplied transfer)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   * import * as Layer from "effect/Layer"
   *
   * import { Artifact } from "@beep/github-actions/Artifact"
   *
   * const layer = Artifact.layerWith({
   *   uploadFile: dual(2, (_url: string, _file: string) => Effect.void),
   *   downloadToFile: dual(2, (_url: string, _file: string) => Effect.void)
   * })
   * Layer.isLayer(layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerWith = (
    transfer: FileBlobTransfer
  ): Layer.Layer<
    Artifact,
    never,
    | ActionEnvironment
    | HttpClient.HttpClient
    | FileSystem.FileSystem
    | Path.Path
    | ChildProcessSpawner.ChildProcessSpawner
  > => Layer.effect(Artifact, make(transfer).pipe(Effect.map((shape) => Artifact.of(shape))))

  /**
   * A test double. Unstubbed members die rather than reporting an empty run.
   *
   * **Example** (Stub an empty artifact listing)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { Artifact } from "@beep/github-actions/Artifact"
   *
   * const artifacts = Artifact.makeTest({ list: Effect.succeed([]) })
   * Effect.runSync(artifacts.list).length // => 0
   * ```
   *
   * @category constructors
   */
  static readonly makeTest: (overrides?: Partial<ArtifactShape>) => ArtifactShape = (overrides) => ({
    ...unstubbedMembers,
    ...overrides
  })

  /**
   * {@link Artifact.makeTest} behind a `Layer`.
   *
   * **Example** (Provide an artifact listing test double)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   *
   * import type { ArtifactShape } from "@beep/github-actions/Artifact"
   * import { Artifact } from "@beep/github-actions/Artifact"
   *
   * const program = Effect.flatMap(Artifact, (artifacts: ArtifactShape) => artifacts.list)
   * const task = Effect.gen(function* () {
   *   const services = yield* Layer.build(Artifact.layerTest({ list: Effect.succeed([]) }))
   *   return yield* program.pipe(Effect.provideContext(services))
   * }).pipe(Effect.scoped)
   * Effect.runSync(task).length // => 0
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<ArtifactShape>): Layer.Layer<Artifact> =>
    Layer.sync(Artifact, () => {
      const shape = Artifact.makeTest(overrides)
      const download: ArtifactShape["download"] = shape.download
      const get: ArtifactShape["get"] = shape.get
      const list: ArtifactShape["list"] = shape.list
      const remove: ArtifactShape["remove"] = shape.remove
      const upload: ArtifactShape["upload"] = shape.upload
      return Artifact.of({ download, get, list, remove, upload })
    })
}
