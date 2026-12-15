import { describe } from "@effect/vitest"

import { SecretInfo } from "@beep/github/RepositorySecret"

import { roundTrips } from "./support/roundTrips.ts"

describe("RepositorySecret schema property floor", () => {
  roundTrips({ name: "SecretInfo", schema: SecretInfo })
})
