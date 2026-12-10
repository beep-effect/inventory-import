import { describe } from "@effect/vitest"

import { IdentityTokenError } from "@beep/sbom/IdentityToken"

import { roundTrips } from "./support/fcRuns.ts"

describe("IdentityToken property floor", () => {
  roundTrips("IdentityTokenError", IdentityTokenError)
})
