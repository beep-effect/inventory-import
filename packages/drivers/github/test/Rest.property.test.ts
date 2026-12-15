import { describe } from "@effect/vitest"

import { PageOptions } from "@beep/github/Rest"

import { roundTrips } from "./support/roundTrips.ts"

describe("Rest schema property floor", () => {
  roundTrips({ name: "PageOptions", schema: PageOptions })
})
