import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as S from "effect/Schema"

import type { IdCodec, SchemaIdentity } from "@beep/epistemics/Factory/FactoryModel"
import * as Identity from "@beep/identity/Identity"
import { withStatics } from "@beep/schema/SchemaUtils"

describe("Factory parameter types", () => {
  it("accepts branded string and number ids and any package composer", () => {
    const partyId = S.String.pipe(
      S.brand("PartyId"),
      withStatics((schema) => ({ is: S.is(schema) }))
    )
    const evidenceId = S.Int.check(S.isGreaterThan(0)).pipe(
      S.brand("EvidenceRowId"),
      withStatics((schema) => ({ is: S.is(schema) }))
    )
    const codecs: ReadonlyArray<IdCodec> = [partyId, evidenceId]
    const domain: SchemaIdentity = Identity.make("@beep/epistemic-domain")
    const scratch: SchemaIdentity = Identity.make("@beep/scratch")
    expect(codecs).toHaveLength(2)
    assertTrue(partyId.is("party-1"))
    assertTrue(evidenceId.is(1))
    expect(scratch.id("Claim")).not.toBe(domain.id("Claim"))
  })
})
