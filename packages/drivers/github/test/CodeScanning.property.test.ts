import { describe } from "@effect/vitest"

import { CodeScanningSetup } from "@beep/github/CodeScanning"

import { roundTrips } from "./support/roundTrips.ts"

describe("CodeScanning schema property floor", () => {
  roundTrips({ name: "CodeScanningSetup", schema: CodeScanningSetup })
})
