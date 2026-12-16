/**
 * Where an event is in its stream, the mark a projection's write leaves for it, and a key worked out from a name: what
 * every context's projections key their writes and their lines by. The one thing not to break: a write is made once
 * for each place, and the same name gives the same key on every store.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"
import * as Digest from "effect/crypto/Digest"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * Where an event is in its stream: what makes each write happen once
 *
 * **Details**
 *
 * Where an event is in its aggregate's stream: the stream and the event's number in it. A projection's write is made
 * once for each.
 *
 * @category models
 */
export class WritePlace extends S.Opaque<WritePlace, { readonly brand: unique symbol }>()(
  S.Struct({
    stream: S.String.check(S.isMinLength(1)).pipe(S.annotateKey({ description: "The event's stream" })),
    seq: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "The event's number in that stream, from 1" })
    )
  }).pipe(
    $I.annotate("WritePlace", {
      description: "Where an event is in its stream: what makes each write happen once"
    })
  )
) {}
export declare namespace WritePlace {
  /**
   * The `WritePlace` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly stream: string
    readonly seq: number
  }
}

/**
 * The mark a write leaves: its event's stream and number
 *
 * **Details**
 *
 * The mark a write leaves, as the marker row is keyed: its event's stream, a `:` and the event's number. Read into the
 * place it names, and written back as the same text; a stream may hold a `:` of its own (a SKU's key can).
 *
 * @category models
 */
export const WriteMark = S.TemplateLiteralParser([
  S.String.check(S.isMinLength(1)),
  ":",
  S.String.check(S.isPattern(/^[1-9][0-9]*$/, { expected: "an event's number, from 1" })).pipe(
    S.decodeTo(S.FiniteFromString),
    S.decodeTo(S.Int)
  )
]).pipe(
  S.decodeTo(WritePlace, {
    decode: SchemaGetter.transform(([stream, , seq]) => ({ stream, seq })),
    encode: SchemaGetter.transform(({ stream, seq }: WritePlace.Encoded) => Tuple.make(stream, ":", seq))
  }),
  $I.annotate("WriteMark", { description: "The mark a write leaves: its event's stream and number" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)
export type WriteMark = typeof WriteMark.Type
export declare namespace WriteMark {
  /**
   * The `WriteMark` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = `${string}:${string}`
}

/** The bytes of a text's MD5, when the installed Effect gives the digest at hand (it does: `Digest.md5`). */
const md5Of = (text: string): O.Option<Uint8Array> =>
  O.map(O.fromUndefinedOr(Digest.md5.implementation), (digest) => digest(new TextEncoder().encode(text)))

/**
 * A key worked out from `name`, written as a UUID: the MD5 of the name, with the version and variant bits of a v4 (as
 * a name-based UUID is made). The same name gives the same key on every store; two names give two keys. Activity reads
 * every line's id as a UUID, so a line keyed by what wrote it is keyed by this.
 *
 * **Example** (Deriving a stable UUID for a matching change)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { nameUuidOf } from "@inventory/kernel/EventPlace"
 *
 * nameUuidOf("DraftRows:Import/x:matching:2")
 * // => O.some("5729396f-32e1-4bc1-b4ec-4e146c964155")
 * ```
 *
 * @category converting
 */
export const nameUuidOf = (name: string): O.Option<string> =>
  O.map(md5Of(name), (bytes) => {
    const hex = A.join(
      A.map(A.fromIterable(bytes), (byte, at) =>
        Str.padStart(2, "0")((at === 6 ? (byte & 0x0f) | 0x40 : at === 8 ? (byte & 0x3f) | 0x80 : byte).toString(16))
      ),
      ""
    )
    // An MD5 is 16 bytes, so `hex` is 32 digits: the last part runs from 20 to 32.
    const part: {
      (to: number): (from: number) => string
      (from: number, to: number): string
    } = dual(2, (from: number, to: number): string => Str.slice(from, to)(hex))
    return `${part(0, 8)}-${part(8, 12)}-${part(12, 16)}-${part(16, 20)}-${part(20, 32)}`
  })
