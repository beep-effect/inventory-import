/**
 * The host platform the real-process suites run on: the Node services layer and the synchronous builtins their
 * fixtures stage files and children with.
 *
 * @packageDocumentation
 */

import * as NodeCrypto from "@effect/platform-node/NodeCrypto"
import * as NodeServices from "@effect/platform-node/NodeServices"
import * as Layer from "effect/Layer"
import type * as Digest from "effect/crypto/Digest"

/**
 * The Node platform services (filesystem, path, spawner, terminal) the real-process suites provide, plus the
 * `Digest` family the cache key and artifact hashing read (`NodeServices` no longer bundles crypto).
 *
 * @category layers
 */
export const nativePlatform: Layer.Layer<NodeServices.NodeServices | Digest.Digest> = Layer.mergeAll(
  NodeServices.layer,
  NodeCrypto.layerDigest
)

/**
 * The host's `node:fs`; the fixtures use its synchronous members.
 *
 * @category constants
 */
export const hostFs: typeof import("node:fs") = process.getBuiltinModule("node:fs")

/**
 * The host's `node:os`, for the temp root the fixtures stage scratch directories under.
 *
 * @category constants
 */
export const hostOs: typeof import("node:os") = process.getBuiltinModule("node:os")

/**
 * The host's `node:path`.
 *
 * @category constants
 */
export const hostPath: typeof import("node:path") = process.getBuiltinModule("node:path")

/**
 * The host's `node:child_process`, for the fixtures that run a real child to completion.
 *
 * @category constants
 */
export const hostChildProcess: typeof import("node:child_process") = process.getBuiltinModule("node:child_process")

/**
 * The host's `node:crypto`, for the fixtures that digest staged bytes.
 *
 * @category constants
 */
export const hostCrypto: typeof import("node:crypto") = process.getBuiltinModule("node:crypto")
