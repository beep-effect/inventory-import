import { describe } from "@effect/vitest"

import { CodeScanningSetup } from "@beep/github/CodeScanning"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

describe("CodeScanning schema property floor", () => {
  roundTrips({ name: "CodeScanningSetup", schema: CodeScanningSetup })
})
