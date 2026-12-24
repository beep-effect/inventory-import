/**
 * Organization artifact storage records through GitHub's REST API.
 *
 * **Details**
 *
 * Records where a published artifact is stored, keyed by its package URL and digest. The endpoint is
 * organization-scoped; the organization comes from the `Repo` owner on each call.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import * as O from "@beep/utils/Option"

import type { GitHubClientShape } from "./GitHubClient.service.ts"
import { GitHubClient } from "./GitHubClient.service.ts"
import type { GitHubError } from "./GitHubError.rules.ts"
import { Repo } from "./Repo.service.ts"
import { $I } from "./internal/identity.ts"
import { UnstubbedTarget, unstubbedFor } from "./internal/testDouble.ts"

/**
 * What to record about a published artifact.
 *
 * **Details**
 *
 * These are the fields GitHub's storage-record endpoint accepts.
 *
 * **Example** (Construct an artifact storage record)
 *
 * ```ts
 * import { StorageRecordInput } from "@beep/github/ArtifactMetadata"
 *
 * const input = StorageRecordInput.make({
 *   name: "pkg:npm/example@1.0.0",
 *   digest: "sha256:abc123",
 *   registryUrl: "https://registry.npmjs.org",
 *   repository: "example"
 * })
 * input.digest // => "sha256:abc123"
 * ```
 *
 * @see {@link StorageRecordInput.Encoded} for fields such as `name` and `digest`
 * @category models
 */
export class StorageRecordInput extends S.Opaque<StorageRecordInput, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The artifact's package URL (purl). */
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The artifact's package URL (purl)." })),
    /** Its content digest, as `algorithm:hex`. */
    digest: S.NonEmptyString.pipe(S.annotateKey({ description: "Its content digest, as `algorithm:hex`." })),
    /** The registry's base URL. */
    registryUrl: S.NonEmptyString.pipe(S.annotateKey({ description: "The registry's base URL." })),
    /** The repository name **within the registry**. */
    repository: S.NonEmptyString.pipe(S.annotateKey({ description: "The repository name **within the registry**." })),
    /** Where the artifact is stored, when there is a direct URL. */
    artifactUrl: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "Where the artifact is stored, when there is a direct URL." })
    ),
    /** The artifact's path within the registry, when there is one. */
    path: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The artifact's path within the registry, when there is one." })
    )
  }).pipe($I.annotate("StorageRecordInput", { description: "What to record about a published artifact." }))
) {}

export declare namespace StorageRecordInput {
  /**
   * {@link StorageRecordInput} as it is encoded.
   *
   * @see {@link StorageRecordInput} for the schema that checks fields such as `name` and `digest`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly digest: string
    readonly registryUrl: string
    readonly repository: string
    readonly artifactUrl?: string
    readonly path?: string
  }
}

/**
 * Organization-level artifact metadata.
 *
 * **Details**
 *
 * The endpoint is org-scoped rather than repository-scoped, but the organization is resolved from {@link Repo}'s
 * `owner` per call like every other resource. `Repo.provide` covers the cross-org case, exactly as it covers the
 * cross-repository one.
 *
 * @category services
 */
export interface ArtifactMetadataShape {
  /** Record where a published artifact lives; returns the ids GitHub stored. */
  readonly createStorageRecord: (input: StorageRecordInput) => Effect.Effect<ReadonlyArray<number>, GitHubError, Repo>
}

const unstubbed = unstubbedFor(UnstubbedTarget.make({ service: "ArtifactMetadata" }))

const storedIds = (records: ReadonlyArray<{ readonly id?: unknown }> | undefined): ReadonlyArray<number> => {
  if (P.isUndefined(records)) {
    return []
  }
  const ids = A.map(records, (record) => record.id)
  return A.filter(ids, P.isNumber)
}

/**
 * Records where published artifacts are stored, at the organization level.
 *
 * **Details**
 *
 * Provide it with {@link ArtifactMetadata.layer}, which needs a `GitHubClient`; `createStorageRecord` also needs a
 * `Repo` in `R`.
 *
 * **Example** (Compose the ArtifactMetadata service)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { ArtifactMetadata, StorageRecordInput } from "@beep/github/ArtifactMetadata"
 *
 * const input = StorageRecordInput.make({
 *   name: "pkg:npm/example@1.0.0",
 *   digest: "sha256:abc123",
 *   registryUrl: "https://registry.npmjs.org",
 *   repository: "example"
 * })
 * const program = Effect.flatMap(ArtifactMetadata, (service) => service.createStorageRecord(input))
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category services
 */
export class ArtifactMetadata extends Context.Service<ArtifactMetadata, ArtifactMetadataShape>()(
  $I.id("ArtifactMetadata")
) {
  /**
   * The live service, built over a `GitHubClient`.
   *
   * **Example** (Build the live ArtifactMetadata layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { ArtifactMetadata } from "@beep/github/ArtifactMetadata"
   *
   * Layer.isLayer(ArtifactMetadata.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<ArtifactMetadata, never, GitHubClient> = Layer.effect(
    ArtifactMetadata,
    Effect.gen(function* () {
      const client: GitHubClientShape = yield* GitHubClient
      const createStorageRecord: ArtifactMetadataShape["createStorageRecord"] = Effect.fn(
        "ArtifactMetadata.createStorageRecord"
      )(function* (input: StorageRecordInput): Effect.fn.Return<ReadonlyArray<number>, GitHubError, Repo> {
        const { owner } = yield* Repo
        const stored = yield* client.request("POST /orgs/{org}/artifacts/metadata/storage-record", {
          org: owner,
          name: input.name,
          digest: input.digest,
          registry_url: input.registryUrl,
          repository: input.repository,
          ...O.getSomesStruct({
            artifact_url: O.fromUndefinedOr(input.artifactUrl),
            path: O.fromUndefinedOr(input.path)
          })
        })
        return storedIds(stored.storage_records)
      })
      return ArtifactMetadata.of({ createStorageRecord })
    })
  )

  /**
   * An in-memory double: an unstubbed member dies naming itself when it runs.
   *
   * **Example** (Stub ArtifactMetadata operations)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { ArtifactMetadata } from "@beep/github/ArtifactMetadata"
   *
   * const service = ArtifactMetadata.makeTest({ createStorageRecord: () => Effect.succeed([]) })
   * typeof service.createStorageRecord // => "function"
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<ArtifactMetadataShape>): ArtifactMetadataShape => {
    const given: Partial<ArtifactMetadataShape> = P.isUndefined(overrides) ? {} : overrides
    const createStorageRecord: ArtifactMetadataShape["createStorageRecord"] = P.isUndefined(given.createStorageRecord)
      ? () => Effect.die(unstubbed("createStorageRecord"))
      : given.createStorageRecord
    return { createStorageRecord }
  }

  /**
   * {@link ArtifactMetadata.makeTest} behind a `Layer`.
   *
   * **Example** (Provide an ArtifactMetadata test layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { ArtifactMetadata } from "@beep/github/ArtifactMetadata"
   *
   * Layer.isLayer(ArtifactMetadata.layerTest()) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<ArtifactMetadataShape>): Layer.Layer<ArtifactMetadata> =>
    Layer.sync(ArtifactMetadata, () => {
      const shape = ArtifactMetadata.makeTest(overrides)
      const createStorageRecord: ArtifactMetadataShape["createStorageRecord"] = shape.createStorageRecord
      return ArtifactMetadata.of({ createStorageRecord })
    })
}
