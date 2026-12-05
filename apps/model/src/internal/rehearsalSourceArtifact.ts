/**
 * The source rehearsal cannot start unless the bundle replaces this placeholder with the reviewed native artifact.
 * Loading it unreplaced stops the Worker at start, before any object is reached.
 *
 * @packageDocumentation
 */

import * as Result from "effect/Result"

import { Invariant } from "@inventory/kernel/Invariant"

import type { withRehearsalCapture } from "./rehearsalEntrypoints.ts"

type NativeModelClass = Parameters<typeof withRehearsalCapture>[0]["base"]

const missingArtifact: {
  readonly catalog: NativeModelClass
  readonly usage: NativeModelClass
  readonly worker: unknown
} = Result.getOrThrowWith(
  Result.fail(
    Invariant.make({ message: "The source rehearsal requires the reviewed native Worker artifact bundle alias." })
  ),
  (invariant) => invariant
)

const { catalog, usage, worker } = missingArtifact

/**
 * The native catalog model class, supplied by the reviewed artifact.
 *
 * @category services
 */
export { catalog as "Catalog.Domain" }

/**
 * The native usage model class, supplied by the reviewed artifact.
 *
 * @category services
 */
export { usage as "Usage.Domain" }

/**
 * The native Worker's default export, supplied by the reviewed artifact.
 *
 * @category services
 */
export default worker
