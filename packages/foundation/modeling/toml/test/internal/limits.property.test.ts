import { describe } from "@effect/vitest"

import * as Model from "../../src/internal/limits.ts"
import { roundTrips } from "../support/roundTrips.ts"

describe("schema property floor", () => {
  roundTrips("GuardExceeded encode/decode", Model.GuardExceeded)
})
