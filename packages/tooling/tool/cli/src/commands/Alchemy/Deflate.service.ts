/**
 * The compression a move of the Alchemy pin needs: a raw deflate stream, for the archive it writes, and gzip read
 * back, for the archives the registry serves. The gzip frame around a written stream is `gzipFramed`
 * (`AlchemyTar.rules.ts`), as Python's `GzipFile` writes it.
 *
 * Both run on pako 2.1.0, pinned in this package. Its `deflateRaw` at level 6, memLevel 8 and a 15-bit window is zlib
 * 1.x's deflate, which the Python script the repin replaced used, byte for byte: on 2026-11-29 a move to commit 449ba5c wrote
 * all seventeen rewritten archives as the files kept, and `AlchemyRules.test.ts` holds it to the bytes Python 3.15
 * gave. The bytes do not depend on the bun that runs the command, whose `CompressionStream` wrote other ones
 * (explorations/ideal-architecture/decisions/2026-11-29-commands-only-repin-deflates-with-pako.md).
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"

import * as Pako from "pako"

import { $RepoCliId } from "@beep/identity/packages"

import { RepoError } from "../../Cli.errors.ts"

const $I = $RepoCliId.create("commands/Alchemy/Deflate.service")

/** What the compression does. */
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
export class Deflate extends Context.Service<Deflate, DeflateShape>()($I`Deflate`) {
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
