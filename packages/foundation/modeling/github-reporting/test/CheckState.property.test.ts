import { describe } from "@effect/vitest"

import { CheckState, UnhandledCheckStateError } from "@beep/github-reporting/CheckState"

import { roundTrips } from "./support/fcRuns.ts"

describe("CheckState property floor", () => {
  roundTrips({ name: "UnhandledCheckStateError", schema: UnhandledCheckStateError })
  roundTrips({ name: "CheckState", schema: CheckState })
})
