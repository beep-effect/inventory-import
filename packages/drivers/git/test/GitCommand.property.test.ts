import { describe } from "@effect/vitest"

import { GitConfigScope } from "@beep/git/GitCommand"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

describe("GitCommand schema property floor", () => {
  roundTrips({ name: "GitConfigScope decode(encode(x)) preserves scope and never fails", schema: GitConfigScope })
})
