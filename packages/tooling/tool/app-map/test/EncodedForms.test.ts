/**
 * The guard's schemas read and write their encoded forms as written out: each round trip gives back what it was given.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { FailReason } from "../src/BrowserGuard.schema.ts"
import { DisplayOwner } from "../src/HiddenDisplay.schema.ts"
import { SpecFinding } from "../src/SpecCheck.schema.ts"

// Decodes an encoded value with the schema and encodes it again.
const roundTrip =
  <A, I>(schema: S.Codec<A, I>) =>
  (encoded: I) =>
    S.decodeUnknownEffect(schema)(encoded).pipe(Effect.flatMap(S.encodeEffect(schema)))

describe("an encoded form", () => {
  it.effect(
    "of a held request's failure, a display's owner and a spec's finding round-trips unchanged",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const failed: FailReason.Encoded = "BlockedByClient"
      const running: DisplayOwner.Encoded = { _tag: "Running", program: "Xvfb", arguments: ["Xvfb", ":97"] }
      const absent: DisplayOwner.Encoded = { _tag: "Absent", reason: "no X server holds /tmp/.X97-lock" }
      const finding: SpecFinding.Encoded = { file: "specs/a.spec.ts", line: 3, construct: "a call to fetch" }
      const reason = yield* roundTrip(FailReason)(failed)
      const owners = yield* Effect.forEach([running, absent], roundTrip(DisplayOwner), { concurrency: 1 })
      const found = yield* roundTrip(SpecFinding)(finding)
      expect(reason).toBe(failed)
      expect(owners).toEqual([running, absent])
      expect(found).toEqual(finding)
    })
  )

  it.effect(
    "refuses a finding at line 0",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const finding: SpecFinding.Encoded = { file: "specs/a.spec.ts", line: 0, construct: "a call to fetch" }
      const refused = yield* roundTrip(SpecFinding)(finding).pipe(
        Effect.match({ onFailure: (error) => error._tag, onSuccess: () => "round-tripped" })
      )
      expect(refused).toBe("SchemaError")
    })
  )
})
