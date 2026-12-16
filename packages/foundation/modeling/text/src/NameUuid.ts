/**
 * A key worked out from a name and written as a UUID: the same name gives the same key on every store, two names give
 * two keys. A record keyed by what wrote it (an event's place, a projection's name) is keyed by this where its store
 * reads every key as a UUID.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

/** The bytes of a text's MD5, when the installed Effect gives the digest at hand (it does: `Digest.md5`). */
const md5Of = (text: string): O.Option<Uint8Array> =>
  O.map(O.fromUndefinedOr(Digest.md5.implementation), (digest) => digest(new TextEncoder().encode(text)))

/**
 * A key worked out from `name`, written as a UUID: the MD5 of the name, with the version and variant bits of a v4 (as
 * a name-based UUID is made). The same name gives the same key on every store; two names give two keys.
 *
 * **Example** (Deriving a stable UUID for a matching change)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { nameUuidOf } from "@beep/text/NameUuid"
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
