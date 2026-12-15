import { describe } from "@effect/vitest"

import { VariableInfo } from "@beep/github/RepositoryVariable"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

describe("RepositoryVariable schema property floor", () => {
  roundTrips({ name: "VariableInfo", schema: VariableInfo })
})
