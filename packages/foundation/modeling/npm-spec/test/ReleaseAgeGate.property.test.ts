import { describe } from "@effect/vitest"

import { PartialReleaseAgeGate, ReleaseAgeGate } from "@beep/npm-spec/ReleaseAgeGate"

import { roundTrips } from "./support/fcRuns.ts"

describe("ReleaseAgeGate property floor", () => {
  roundTrips("PartialReleaseAgeGate", PartialReleaseAgeGate)
  roundTrips("ReleaseAgeGate", ReleaseAgeGate)
})
