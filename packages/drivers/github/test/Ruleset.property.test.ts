import { describe } from "@effect/vitest"

import { RulesetInfo, RulesetPayload } from "@beep/github/Ruleset"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

describe("Ruleset schema property floor", () => {
  roundTrips({ name: "RulesetInfo", schema: RulesetInfo })
  roundTrips({ name: "RulesetPayload", schema: RulesetPayload })
})
