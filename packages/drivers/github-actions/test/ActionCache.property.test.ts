import { describe } from "@effect/vitest"

import { ActionCacheError, ActionCacheReason, CacheLookup } from "@beep/github-actions/ActionCache"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

// Every exported ActionCache schema survives encode and decode.
describe("ActionCache property floor", () => {
  roundTrips({ name: "ActionCacheReason", schema: ActionCacheReason })
  roundTrips({ name: "ActionCacheError", schema: ActionCacheError })
  roundTrips({ name: "CacheLookup", schema: CacheLookup })
})
