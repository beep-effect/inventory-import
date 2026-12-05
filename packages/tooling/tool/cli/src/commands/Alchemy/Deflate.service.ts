/**
 * The compression a move of the Alchemy pin needs: a raw deflate stream, for the archive it writes, and gzip read
 * back, for the archives the registry serves. The gzip frame around a written stream is `gzipFramed`
 * (`AlchemyTar.rules.ts`), as Python's `GzipFile` writes it.
 *
 * **Details**
 *
 * Pinning pako keeps regenerated archives independent of Bun's compression implementation. Level 6, memory
 * level 8 and a 15-bit window match the zlib output used for the existing archives. The regression fixtures
 * compare the compressed bytes with Python's output.
 *
 * decision: 2026-11-29-commands-only-repin-deflates-with-pako
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"

import * as Pako from "pako"

import { RepoError } from "../../Cli.errors.ts"
import { $I } from "../../internal/identity.ts"

/**
 * What the compression does.
 *
 * @category services
 */
export interface DeflateShape {
  /** Bytes as one raw deflate stream (no zlib or gzip frame), as zlib writes it at level 6. */
  readonly deflateRaw: (raw: Uint8Array) => Effect.Effect<Uint8Array, RepoError>
  /** A gzip file's bytes, uncompressed; `what` names it in the sentence when it is not gzip. */
  readonly gunzip: (file: { readonly bytes: Uint8Array; readonly what: string }) => Effect.Effect<Uint8Array, RepoError>
}

/** zlib's settings that `GzipFile` used: level 6, memLevel 8, a 15-bit window. */
const zlibSettings = { level: 6, memLevel: 8, windowBits: 15 } as const

/**
 * Raw deflate and gzip for a move of the Alchemy pin.
 *
 * @category services
 */
export class Deflate extends Context.Service<Deflate, DeflateShape>()($I.id("Deflate")) {
  /** pako's deflate and inflate. */
  static readonly layer = Layer.sync(Deflate, () => {
    const deflateRaw: DeflateShape["deflateRaw"] = (raw) =>
      Effect.try({
        try: () => Pako.deflateRaw(raw, zlibSettings),
        catch: (cause) => RepoError.make({ path: "deflate", message: `deflate: ${Formatter.format(cause)}` })
      })
    const gunzip: DeflateShape["gunzip"] = ({ bytes, what }) =>
      Effect.try({
        try: () => Pako.ungzip(bytes),
        catch: (cause) => RepoError.make({ path: what, message: `${what}: not gzip: ${Formatter.format(cause)}` })
      })
    return Deflate.of({ deflateRaw, gunzip })
  })
}
