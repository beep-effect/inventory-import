import { describe } from "@effect/vitest"

import { AttestationListEntry, AttestationListOptions, AttestationRecord } from "@beep/github/Attestation"

import { roundTrips } from "./support/roundTrips.ts"

describe("Attestation schema property floor", () => {
  roundTrips({ name: "AttestationRecord", schema: AttestationRecord })
  roundTrips({ name: "AttestationListEntry", schema: AttestationListEntry })
  roundTrips({ name: "AttestationListOptions", schema: AttestationListOptions })
})
