import { describe } from "@effect/vitest"

import { Dependency } from "@beep/package-json/Dependency"

import { roundTrips } from "./support/fcRuns.ts"

describe("Dependency property floor", () => {
  roundTrips("Dependency", Dependency)
})
