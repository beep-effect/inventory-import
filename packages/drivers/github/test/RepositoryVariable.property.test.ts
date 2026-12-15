import { describe } from "@effect/vitest"

import { VariableInfo } from "@beep/github/RepositoryVariable"

import { roundTrips } from "./support/roundTrips.ts"

describe("RepositoryVariable schema property floor", () => {
  roundTrips({ name: "VariableInfo", schema: VariableInfo })
})
