import { describe } from "@effect/vitest"

import { SecretInfo } from "@beep/github/RepositorySecret"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

describe("RepositorySecret schema property floor", () => {
  roundTrips({ name: "SecretInfo", schema: SecretInfo })
})
