/**
 * Ciphertext transport for private staging rehearsal Workflows. A receipt is published only after the stored parts read
 * back to its digest.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { D1Database } from "@cloudflare/workers-types"

import { $I } from "./identity.ts"

class RehearsalCapsuleRefused extends S.TaggedError<RehearsalCapsuleRefused, { readonly brand: unique symbol }>(
  $I.id("RehearsalCapsuleRefused")
)(
  "RehearsalCapsuleRefused",
  { message: S.String.annotateKey({ description: "A refusal that names no ciphertext." }) },
  { description: "The isolated transfer buffer refused or could not prove a capsule." }
) {}

const refused = (message: string) => RehearsalCapsuleRefused.make({ message })

class RehearsalCapsuleStats extends S.Opaque<RehearsalCapsuleStats, { readonly brand: unique symbol }>()(
  S.Struct({
    parts: S.Int.annotateKey({ description: "The number of stored parts under the digest." }),
    bytes: S.OptionFromNullOr(S.Int).annotateKey({
      description: "The stored ciphertext length; none when no part is stored."
    })
  }).pipe($I.annotate("RehearsalCapsuleStats", { description: "The stored extent of one capsule." }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(RehearsalCapsuleStats)
}

declare namespace RehearsalCapsuleStats {
  /**
   * One aggregate row of the transfer buffer, as D1 returns it.
   *
   * @category models
   */
  export interface Encoded {
    readonly parts: number
    readonly bytes: number | null
  }
}

// Ciphertext is ASCII. Keeping it outside Workflow input/output also covers objects larger
// than the provider's 1 MiB event limit. These two buffers have no application bindings.
const partSize = 64 * 1024
const maxCapsuleBytes = 16 * 1024 * 1024
const hash = (value: string): Effect.Effect<string> =>
  Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))).pipe(
    Effect.map((digest) =>
      A.join(
        A.map(A.fromIterable(new Uint8Array(digest)), (byte) => Str.padStart(byte.toString(16), 2, "0")),
        ""
      )
    )
  )

const partCount: {
  (digest: string): (db: D1Database) => Effect.Effect<number, RehearsalCapsuleRefused>
  (db: D1Database, digest: string): Effect.Effect<number, RehearsalCapsuleRefused>
} = dual(
  2,
  Effect.fnUntraced(function* (db: D1Database, digest: string): Effect.fn.Return<number, RehearsalCapsuleRefused> {
    const row = yield* Effect.promise(() =>
      db
        .prepare("SELECT COUNT(*) AS parts, SUM(length(payload)) AS bytes FROM rehearsal_capsule WHERE digest = ?")
        .bind(digest)
        .first()
    )
    // No row, no stored bytes or a part count that disagrees with the stored length all mean an incomplete capsule.
    const complete = RehearsalCapsuleStats.decodeUnknownOption(row).pipe(
      O.flatMap(({ parts, bytes }) =>
        bytes.pipe(
          O.filter((stored) => stored > 0 && stored <= maxCapsuleBytes && parts === Math.ceil(stored / partSize)),
          O.as(parts)
        )
      )
    )
    return yield* Effect.fromOption(complete, () => refused("Incomplete capsule in the isolated transfer buffer."))
  })
)

const orderedParts: {
  (digest: string, parts: number): (db: D1Database) => Effect.Effect<Array<string>, RehearsalCapsuleRefused>
  (db: D1Database, digest: string, parts: number): Effect.Effect<Array<string>, RehearsalCapsuleRefused>
} = dual(
  3,
  Effect.fnUntraced(function* (
    db: D1Database,
    digest: string,
    parts: number
  ): Effect.fn.Return<Array<string>, RehearsalCapsuleRefused> {
    const payload: Array<string> = []
    for (let start = 0; start < parts; start += 8) {
      const page = yield* Effect.promise(() =>
        db
          .prepare(
            "SELECT part, payload FROM rehearsal_capsule WHERE digest = ? AND part >= ? AND part < ? ORDER BY part"
          )
          .bind(digest, start, start + 8)
          .all<{ readonly part: number; readonly payload: string }>()
      )
      for (const row of page.results) {
        if (row.part !== payload.length || row.payload.length > partSize) {
          return yield* refused("Capsule parts are out of order.")
        }
        payload.push(row.payload)
      }
    }
    return payload
  })
)

/**
 * Check completeness and content integrity when loading an isolated transfer.
 *
 * @category programs
 */
export const readCapsule: {
  /**
   * Data-last: the digest first, then the transfer buffer to read it from.
   *
   * **Example** (Reading one receipt from a buffer given later)
   *
   * ```ts
   * import type { D1Database } from "@cloudflare/workers-types"
   *
   * import { readCapsule } from "./rehearsalCapsules.ts"
   *
   * const digest = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
   * const readReceipt = readCapsule(digest)
   * const fromBuffer = (db: D1Database) => readReceipt(db)
   * typeof fromBuffer
   * // => "function"
   * ```
   */
  (digest: string): (db: D1Database) => Effect.Effect<string, RehearsalCapsuleRefused>
  /**
   * Data-first: the transfer buffer and the digest of its receipt.
   *
   * **Example** (Reading back what was just stored)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { D1Database } from "@cloudflare/workers-types"
   *
   * import { readCapsule, storeCapsule } from "./rehearsalCapsules.ts"
   *
   * const transfer = Effect.fn("transfer")(function* (db: D1Database) {
   *   const receipt = yield* storeCapsule(db, "sealed-envelope")
   *   return yield* readCapsule(db, receipt.capsuleSha256)
   * })
   * typeof transfer
   * // => "function"
   * ```
   */
  (db: D1Database, digest: string): Effect.Effect<string, RehearsalCapsuleRefused>
} = dual(
  2,
  Effect.fn("Rehearsal.readCapsule")(function* (
    db: D1Database,
    digest: string
  ): Effect.fn.Return<string, RehearsalCapsuleRefused> {
    if (!/^[a-f0-9]{64}$/.test(digest)) return yield* refused("Invalid capsule digest.")
    const parts = yield* partCount(db, digest)
    const payload = yield* orderedParts(db, digest, parts)
    const value = A.join(payload, "")
    const valueSha256 = yield* hash(value)
    if (payload.length !== parts || valueSha256 !== digest) {
      return yield* refused("Capsule content differs from its receipt.")
    }
    return value
  })
)

/**
 * Store encrypted parts under their content digest in the source transfer buffer.
 *
 * @category programs
 */
export const storeCapsule: {
  /**
   * Data-last: the envelope first, then the transfer buffer that holds it.
   *
   * **Example** (Storing one envelope in a buffer given later)
   *
   * ```ts
   * import type { D1Database } from "@cloudflare/workers-types"
   *
   * import { storeCapsule } from "./rehearsalCapsules.ts"
   *
   * const storeEnvelope = storeCapsule("sealed-envelope")
   * const intoBuffer = (db: D1Database) => storeEnvelope(db)
   * typeof intoBuffer
   * // => "function"
   * ```
   */
  (
    envelope: string
  ): (
    db: D1Database
  ) => Effect.Effect<{ readonly capsuleSha256: string; readonly parts: number }, RehearsalCapsuleRefused>
  /**
   * Data-first: the transfer buffer and the envelope to store in it.
   *
   * **Example** (Counting the parts of a stored envelope)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { D1Database } from "@cloudflare/workers-types"
   *
   * import { storeCapsule } from "./rehearsalCapsules.ts"
   *
   * const partsOf = Effect.fn("partsOf")(function* (db: D1Database) {
   *   const receipt = yield* storeCapsule(db, "sealed-envelope")
   *   return receipt.parts
   * })
   * typeof partsOf
   * // => "function"
   * ```
   */
  (
    db: D1Database,
    envelope: string
  ): Effect.Effect<{ readonly capsuleSha256: string; readonly parts: number }, RehearsalCapsuleRefused>
} = dual(
  2,
  Effect.fn("Rehearsal.storeCapsule")(function* (
    db: D1Database,
    envelope: string
  ): Effect.fn.Return<{ readonly capsuleSha256: string; readonly parts: number }, RehearsalCapsuleRefused> {
    if (Str.isEmpty(envelope) || envelope.length > maxCapsuleBytes) {
      return yield* refused("Capsule exceeds the transfer budget.")
    }
    const capsuleSha256 = yield* hash(envelope)
    const parts = Math.ceil(envelope.length / partSize)
    const insert = db.prepare(
      "INSERT INTO rehearsal_capsule (digest, part, payload) VALUES (?, ?, ?) ON CONFLICT(digest, part) DO NOTHING"
    )
    for (let start = 0; start < parts; start += 8) {
      const first = start
      const count = Math.min(8, parts - first)
      yield* Effect.promise(() =>
        db.batch(
          A.makeBy(count, (offset) => {
            const part = first + offset
            return insert.bind(capsuleSha256, part, Str.slice(envelope, part * partSize, (part + 1) * partSize))
          })
        )
      )
    }
    // An earlier partial transfer may already own a part. Publish the receipt only after readback.
    yield* readCapsule(db, capsuleSha256)
    return { capsuleSha256, parts }
  })
)
