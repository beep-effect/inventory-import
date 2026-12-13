import { describe } from "@effect/vitest"

import { SigstoreBundle } from "@beep/sbom/SigstoreBundle"

import { roundTrips } from "./support/fcRuns.ts"

describe("SigstoreBundle property floor", () => {
  roundTrips("SigstoreBundle", SigstoreBundle)
})
