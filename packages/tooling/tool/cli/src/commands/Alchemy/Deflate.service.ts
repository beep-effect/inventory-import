/**
 * The compression a move of the Alchemy pin needs: a raw deflate stream, for the archive it writes, and gzip read
 * back, for the archives the registry serves. The gzip frame around a written stream is `gzipFramed`
 * (`AlchemyTar.rules.ts`), as Python's `GzipFile` wrote it.
 *
 * The live layer is the runtime's `CompressionStream` and `DecompressionStream`, what Effect's own archives use. Its
 * deflate is not zlib 1.x at level 6, which `vendor/alchemy/repin.py` used: on 2026-11-29 every one of the seventeen
 * archives a move of commit 449ba5c rewrites came out a few hundred bytes to a few kilobytes apart from the file kept,
 * while the archive inside was byte for byte the same. pako 2.1.0's `deflateRaw` at level 6 gave every file byte for
 * byte, and is not a dependency here; which to keep is Benjamin's (goals/commands-only, step 7).
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"

import { $RepoCliId } from "@beep/identity/packages"

import { RepoError } from "../../Cli.errors.ts"

const $I = $RepoCliId.create("commands/Alchemy/Deflate.service")

/** What the compression does. */
export interface DeflateShape {
  /** Bytes as one raw deflate stream (no zlib or gzip frame). */
  readonly deflateRaw: (raw: Uint8Array) => Effect.Effect<Uint8Array, RepoError>
  /** A gzip file's bytes, uncompressed; `what` names it in the sentence when it is not gzip. */
  readonly gunzip: (file: { readonly bytes: Uint8Array; readonly what: string }) => Effect.Effect<Uint8Array, RepoError>
}

/** A stream's bytes read through a transform, as one array: the transform built here, the reading the one call. */
const through = Effect.fnUntraced(function* ({
  bytes,
  transform,
  what
}: {
  readonly bytes: Uint8Array
  readonly transform: () => CompressionStream | DecompressionStream
  readonly what: string
}): Effect.fn.Return<Uint8Array, RepoError> {
  const answer = new Response(new Blob([new Uint8Array(bytes)]).stream().pipeThrough(transform()))
  const read = yield* Effect.tryPromise({
    try: () => answer.arrayBuffer(),
    catch: (cause) => RepoError.make({ path: what, message: `${what}: ${Formatter.format(cause)}` })
  })
  return new Uint8Array(read)
})

/**
 * Raw deflate and gzip for a move of the Alchemy pin.
 *
 * @category services
 */
export class Deflate extends Context.Service<Deflate, DeflateShape>()($I`Deflate`) {
  /** The runtime's own `CompressionStream` and `DecompressionStream`. */
  static readonly layer = Layer.sync(Deflate, () => {
    const deflateRaw: DeflateShape["deflateRaw"] = (raw) =>
      through({ bytes: raw, transform: () => new CompressionStream("deflate-raw"), what: "deflate" })
    const gunzip: DeflateShape["gunzip"] = ({ bytes, what }) =>
      through({ bytes, transform: () => new DecompressionStream("gzip"), what: `${what}: not gzip` })
    return Deflate.of({ deflateRaw, gunzip })
  })
}
