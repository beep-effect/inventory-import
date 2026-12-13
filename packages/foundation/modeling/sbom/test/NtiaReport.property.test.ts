import { describe } from "@effect/vitest"

import { NtiaElement, NtiaElementId, NtiaReport } from "@beep/sbom/NtiaReport"

import { roundTrips } from "./support/fcRuns.ts"

describe("NtiaReport property floor", () => {
  roundTrips("NtiaElementId", NtiaElementId)
  roundTrips("NtiaElement", NtiaElement)
  roundTrips("NtiaReport", NtiaReport)
})
