/**
 * Artifact constructors for runtime-neutral file processing operations.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import type * as Digest from "effect/crypto/Digest"

import { Sha256HexFromBytes } from "@beep/schema/Sha256"

import { ArtifactId } from "./Artifact.schema.ts"

const deriveArtifactIdDigest = S.decodeUnknownEffect(Sha256HexFromBytes)
const artifactIdTextEncoder = new TextEncoder()

/**
 * Derive a stable artifact identifier from deterministic artifact parts.
 *
 * **Details**
 *
 * The parts are joined with the unit separator, hashed with SHA-256 through the `Digest` service, and decoded as an
 * {@link ArtifactId}; the same parts always give the same identifier.
 *
 * **Example** (Derive an identifier from artifact parts)
 *
 * ```ts
 * import { deriveArtifactId } from "@beep/file-processing/Artifact/ArtifactConstructors"
 * import * as Digest from "effect/crypto/Digest"
 * import * as Effect from "effect/Effect"
 * import * as Str from "effect/String"
 *
 * const id = await Effect.runPromise(
 *   deriveArtifactId(["artifact:parent", "children/message.txt"]).pipe(Effect.provide(Digest.layerWebCrypto))
 * )
 * Str.startsWith("artifact:")(id) // => true
 * ```
 *
 * @category constructors
 */
export const deriveArtifactId = Effect.fn("Artifact.deriveArtifactId")(function* (
  parts: ReadonlyArray<string>
): Effect.fn.Return<ArtifactId, S.SchemaError, Digest.Digest> {
  const digest = yield* deriveArtifactIdDigest(artifactIdTextEncoder.encode(A.join(parts, "\x1f")))
  return yield* ArtifactId.decodeUnknownEffect(`artifact:${digest}`)
})
