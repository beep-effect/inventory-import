import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as S from "effect/Schema"

import type { IdCodec, SchemaIdentity } from "@beep/epistemics/Factory/FactoryModel"
import * as Identity from "@beep/identity/Identity"

describe("Factory parameter types", () => {
  it("accepts branded string and number ids and any package composer", () => {
    const partyId: IdCodec = S.String.pipe(S.brand("PartyId"))
    const evidenceId: IdCodec = S.Int.check(S.isGreaterThan(0)).pipe(S.brand("EvidenceRowId"))
    const domain: SchemaIdentity = Identity.make("@beep/epistemic-domain")
    const scratch: SchemaIdentity = Identity.make("@beep/scratch")
    assertTrue(S.is(partyId)("party-1"))
    assertTrue(S.is(evidenceId)(1))
    expect(scratch.id("Claim")).not.toBe(domain.id("Claim"))
  })
})
