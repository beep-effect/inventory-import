/**
 * The Box service: typed calls to the Box content API through box-node-sdk, one member for each SDK manager the
 * driver wraps, every failure a `BoxError`.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import * as Struct from "effect/Struct"

import { BoxCcgAuth, BoxClient, BoxDeveloperTokenAuth, CcgConfig } from "box-node-sdk"

import { getSomesStruct } from "@beep/utils/Option"

import type { BoxCcgConfig, BoxConfigShape } from "./Box.config.ts"
import { BoxConfig } from "./Box.config.ts"
import type { BoxError } from "./Box.errors.ts"
import type { BoxStreamingOperations } from "./BoxStreaming.rules.ts"
import { makeStreamingOperations } from "./BoxStreaming.rules.ts"
import type { BoxGeneratedOperations } from "./generated/BoxOperations.rules.ts"
import { makeGeneratedOperations } from "./generated/BoxOperations.rules.ts"
import { makeRunSdkCall } from "./internal/boxRuntime.ts"
import { $I } from "./internal/identity.ts"

/**
 * What the Box service offers: for each SDK manager it wraps, that manager's operations, the generated ones and the
 * byte ones together.
 *
 * @category services
 */
export interface BoxShape {
  readonly avatars: BoxGeneratedOperations["avatars"] & BoxStreamingOperations["avatars"]
  readonly chunkedUploads: BoxGeneratedOperations["chunkedUploads"] & BoxStreamingOperations["chunkedUploads"]
  readonly downloads: BoxGeneratedOperations["downloads"] & BoxStreamingOperations["downloads"]
  readonly events: BoxGeneratedOperations["events"] & BoxStreamingOperations["events"]
  readonly files: BoxGeneratedOperations["files"] & BoxStreamingOperations["files"]
  readonly folderMetadata: BoxGeneratedOperations["folderMetadata"]
  readonly folders: BoxGeneratedOperations["folders"]
  readonly listCollaborations: BoxGeneratedOperations["listCollaborations"]
  readonly metadataCascadePolicies: BoxGeneratedOperations["metadataCascadePolicies"]
  readonly metadataTemplates: BoxGeneratedOperations["metadataTemplates"]
  readonly retentionPolicies: BoxGeneratedOperations["retentionPolicies"]
  readonly retentionPolicyAssignments: BoxGeneratedOperations["retentionPolicyAssignments"]
  readonly signRequests: BoxGeneratedOperations["signRequests"]
  readonly signTemplates: BoxGeneratedOperations["signTemplates"]
  readonly uploads: BoxGeneratedOperations["uploads"] & BoxStreamingOperations["uploads"]
  readonly userCollaborations: BoxGeneratedOperations["userCollaborations"]
  readonly users: BoxGeneratedOperations["users"]
  readonly webhooks: BoxGeneratedOperations["webhooks"]
  readonly zipDownloads: BoxGeneratedOperations["zipDownloads"] & BoxStreamingOperations["zipDownloads"]
}

/** An SDK client signed in with a developer token. */
const developerTokenClient = (config: BoxConfigShape): BoxClient =>
  new BoxClient({ auth: new BoxDeveloperTokenAuth({ token: Redacted.value(config.token) }) })

/** An SDK client signed in with a Client Credentials Grant, as its one subject. */
const ccgClient = (config: BoxCcgConfig): BoxClient =>
  new BoxClient({
    auth: new BoxCcgAuth({
      config: new CcgConfig({
        clientId: config.clientId,
        clientSecret: Redacted.value(config.clientSecret),
        ...getSomesStruct({ enterpriseId: config.enterpriseId, userId: config.userId })
      })
    })
  })

/**
 * Typed calls to the Box content API through box-node-sdk.
 *
 * **Details**
 *
 * Each payload is decoded before the SDK is called and each answer is decoded before it is returned; a byte answer is
 * a stream that aborts the request when it ends. Use `layer` in a program, `makeLayer` or `makeCcgLayer` when the
 * caller holds the credentials, and `makeLayerFromClient` with a client the caller made.
 *
 * **Example** (Read a file's record)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { Box } from "@beep/box/Box"
 *
 * const program = Effect.gen(function* () {
 *   const box = yield* Box
 *   return yield* box.files.getFileById({ fileId: "12345" })
 * })
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category services
 */
export class Box extends Context.Service<Box, BoxShape>()($I.id("Box")) {
  /**
   * The service over an SDK client the caller made and signed in.
   *
   * **Example** (A service over a stand-in client)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   * import { Box } from "@beep/box/Box"
   *
   * Layer.isLayer(Box.makeLayerFromClient({})) // => true
   * ```
   *
   * @category layers
   */
  static readonly makeLayerFromClient = (client: unknown): Layer.Layer<Box> =>
    Layer.sync(Box, () => {
      const generated = makeGeneratedOperations(makeRunSdkCall(client))
      const streaming = makeStreamingOperations(client)
      const avatars: BoxShape["avatars"] = Struct.assign(generated.avatars, streaming.avatars)
      const chunkedUploads: BoxShape["chunkedUploads"] = Struct.assign(
        generated.chunkedUploads,
        streaming.chunkedUploads
      )
      const downloads: BoxShape["downloads"] = Struct.assign(generated.downloads, streaming.downloads)
      const events: BoxShape["events"] = Struct.assign(generated.events, streaming.events)
      const files: BoxShape["files"] = Struct.assign(generated.files, streaming.files)
      const folderMetadata: BoxShape["folderMetadata"] = generated.folderMetadata
      const folders: BoxShape["folders"] = generated.folders
      const listCollaborations: BoxShape["listCollaborations"] = generated.listCollaborations
      const metadataCascadePolicies: BoxShape["metadataCascadePolicies"] = generated.metadataCascadePolicies
      const metadataTemplates: BoxShape["metadataTemplates"] = generated.metadataTemplates
      const retentionPolicies: BoxShape["retentionPolicies"] = generated.retentionPolicies
      const retentionPolicyAssignments: BoxShape["retentionPolicyAssignments"] = generated.retentionPolicyAssignments
      const signRequests: BoxShape["signRequests"] = generated.signRequests
      const signTemplates: BoxShape["signTemplates"] = generated.signTemplates
      const uploads: BoxShape["uploads"] = Struct.assign(generated.uploads, streaming.uploads)
      const userCollaborations: BoxShape["userCollaborations"] = generated.userCollaborations
      const users: BoxShape["users"] = generated.users
      const webhooks: BoxShape["webhooks"] = generated.webhooks
      const zipDownloads: BoxShape["zipDownloads"] = Struct.assign(generated.zipDownloads, streaming.zipDownloads)
      return Box.of({
        avatars,
        chunkedUploads,
        downloads,
        events,
        files,
        folderMetadata,
        folders,
        listCollaborations,
        metadataCascadePolicies,
        metadataTemplates,
        retentionPolicies,
        retentionPolicyAssignments,
        signRequests,
        signTemplates,
        uploads,
        userCollaborations,
        users,
        webhooks,
        zipDownloads
      })
    })

  /**
   * The service signed in with a developer token the caller holds.
   *
   * **Example** (A service from a held token)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   * import * as Redacted from "effect/Redacted"
   * import { Box } from "@beep/box/Box"
   * import { BoxDeveloperTokenConfig } from "@beep/box/BoxConfig"
   *
   * Layer.isLayer(Box.makeLayer(BoxDeveloperTokenConfig.make({ token: Redacted.make("a token") }))) // => true
   * ```
   *
   * @category layers
   */
  static readonly makeLayer = (config: BoxConfigShape): Layer.Layer<Box> =>
    Box.makeLayerFromClient(developerTokenClient(config))

  /**
   * The service signed in with a Client Credentials Grant the caller holds.
   *
   * **Example** (A service for an enterprise's service account)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   * import * as O from "effect/Option"
   * import * as Redacted from "effect/Redacted"
   * import { Box } from "@beep/box/Box"
   * import { BoxCcgConfig } from "@beep/box/BoxConfig"
   *
   * const layer = Box.makeCcgLayer(
   *   BoxCcgConfig.make({ clientId: "a client", clientSecret: Redacted.make("a secret"), enterpriseId: O.some("1") })
   * )
   * Layer.isLayer(layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly makeCcgLayer = (config: BoxCcgConfig): Layer.Layer<Box> => Box.makeLayerFromClient(ccgClient(config))

  /**
   * The service signed in with the developer token in `CLOUD_BOX_TOKEN`.
   *
   * **Details**
   *
   * A missing variable fails the build with a `BoxError` whose reason is `Config`.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<Box, BoxError> = BoxConfig.pipe(
    Effect.map(Box.makeLayer),
    Layer.unwrap,
    Layer.provide(BoxConfig.layer)
  )
}
