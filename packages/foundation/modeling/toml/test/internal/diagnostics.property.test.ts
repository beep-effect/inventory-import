import { describe } from "@effect/vitest"

import * as Model from "../../src/internal/diagnostics.ts"
import { roundTrips } from "../support/roundTrips.ts"

describe("schema property floor", () => {
  roundTrips("RawDiagnostic encode/decode", Model.RawDiagnostic)
  roundTrips("RawTomlError encode/decode", Model.RawTomlError)
})
