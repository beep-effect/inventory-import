import { describe, expect, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"

import { IRI } from "@beep/iri/Iri"
import { ActivityRecord, ActivityRecordInvalid, verifyActivityRecord } from "@beep/jsonc/ActivityRecord"
import { ActivityPin, ActivityStart, mintActivityId } from "@beep/jsonc/ActivityStart"
import type { JsoncCanonicalizeError } from "@beep/jsonc/JsoncFingerprint"
import type { PreimageMintError } from "@beep/jsonc/Mint"
import { ContentHash } from "@beep/schema/ContentHash"

const decodeRecord = S.decodeUnknownEffect(ActivityRecord)

const encodeRecord = S.encodeEffect(ActivityRecord)

const entity = ContentHash.make(`sha256:${Str.repeat(64)("a")}`)

const startOf: {
  (operation: string): (started: number) => ActivityStart
  (started: number, operation: string): ActivityStart
} = dual(2, (started: number, operation: string): ActivityStart =>
  ActivityStart.make({
    operation: IRI.make(operation),
    pin: ActivityPin.cases.Engine.make({ engine: "langextract", edition: "1.0.0" }),
    promptDigest: O.none(),
    used: HashSet.make(entity),
    started: DateTime.makeUnsafe(started)
  })
)

const startAt = (started: number) => startOf(started, "https://example.org/ops/extract")

const recordFor: {
  (ended: number): (start: ActivityStart) => Effect.Effect<ActivityRecord, PreimageMintError, Digest.Digest>
  (start: ActivityStart, ended: number): Effect.Effect<ActivityRecord, PreimageMintError, Digest.Digest>
} = dual(
  2,
  Effect.fnUntraced(function* (
    start: ActivityStart,
    ended: number
  ): Effect.fn.Return<ActivityRecord, PreimageMintError, Digest.Digest> {
    const id = yield* mintActivityId(start)
    return ActivityRecord.make({
      id,
      start,
      generated: HashSet.empty(),
      ended: DateTime.makeUnsafe(ended),
      outcome: "Completed"
    })
  })
)

describe("ActivityRecord", () => {
  it.layer(Digest.layerWebCrypto)("verification", (it) => {
    it.effect(
      "verifies a record whose id re-mints from its start and round-trips it",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        ActivityRecordInvalid | JsoncCanonicalizeError | S.SchemaError,
        Digest.Digest
      > {
        const record = yield* recordFor(startAt(10), 20)
        const verified = yield* verifyActivityRecord(record)
        const encoded = yield* encodeRecord(record)
        const decoded = yield* decodeRecord(encoded)
        expect(verified).toBe(record)
        expect(decoded.id).toBe(record.id)
        expect(DateTime.toEpochMillis(decoded.ended)).toBe(20)
      })
    )

    it.effect(
      "refuses a record whose start was tampered after the id was minted",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        ActivityRecord | JsoncCanonicalizeError | S.SchemaError,
        Digest.Digest
      > {
        const record = yield* recordFor(startAt(10), 20)
        const tampered = ActivityRecord.make(
          Struct.assign(record, { start: startOf(10, "https://example.org/ops/other") })
        )
        const refusal = yield* Effect.flip(verifyActivityRecord(tampered))
        expect(refusal).toEqual(ActivityRecordInvalid.make({ reason: "IdMismatch" }))
      })
    )

    it.effect(
      "refuses a record that ends before it starts",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, JsoncCanonicalizeError | S.SchemaError, Digest.Digest> {
        const record = yield* recordFor(startAt(10), 20)
        const encoded = yield* encodeRecord(record)
        const refused = yield* Effect.result(decodeRecord({ ...encoded, ended: 5 }))
        assertFailure(
          Result.mapError(refused, (error) => error instanceof S.SchemaError),
          true
        )
      })
    )

    it.effect(
      "refuses a failed record that generated an entity",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, JsoncCanonicalizeError | S.SchemaError, Digest.Digest> {
        const record = yield* recordFor(startAt(10), 20)
        const encoded = yield* encodeRecord(record)
        const failedWithOutput = yield* Effect.result(
          decodeRecord({ ...encoded, outcome: "Failed", generated: [entity] })
        )
        const failedEmpty = yield* decodeRecord({ ...encoded, outcome: "Failed" })
        assertFailure(
          Result.mapError(failedWithOutput, (error) => error instanceof S.SchemaError),
          true
        )
        expect(failedEmpty.outcome).toBe("Failed")
      })
    )
  })
})
