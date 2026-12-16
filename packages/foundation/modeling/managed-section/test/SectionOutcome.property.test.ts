import { describe } from "@effect/vitest"

import { CheckOutcome, SyncOutcome } from "@beep/managed-section/SectionOutcome"

import { roundTrips } from "./support/fcRuns.ts"

describe("SectionOutcome schema properties", () => {
  roundTrips("SyncOutcome", SyncOutcome)
  roundTrips("CheckOutcome", CheckOutcome)
})
