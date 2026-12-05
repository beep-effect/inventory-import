/**
 * The source rehearsal cannot start unless the bundle replaces this placeholder with the reviewed native artifact.
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import type { withRehearsalCapture } from "./rehearsalEntrypoints.ts"

type NativeModelClass = Parameters<typeof withRehearsalCapture>[0]["base"]

const missingArtifact: {
  readonly catalog: NativeModelClass
  readonly usage: NativeModelClass
  readonly worker: unknown
} = Effect.runSync(Effect.die("The source rehearsal requires the reviewed native Worker artifact bundle alias."))

const { catalog, usage, worker } = missingArtifact

export { catalog as "Catalog.Domain", usage as "Usage.Domain" }
export default worker
