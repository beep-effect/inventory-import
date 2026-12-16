import { describe } from "@effect/vitest"

import { PlacedSection, Section, SectionId, SectionKey } from "@beep/managed-section/Section"

import { roundTrips } from "./support/fcRuns.ts"

describe("Section schema properties", () => {
  roundTrips("SectionKey", SectionKey)
  roundTrips("SectionId", SectionId)
  roundTrips("Section", Section)
  roundTrips("PlacedSection", PlacedSection)
})
