import { describe } from "@effect/vitest"

import {
  BasicCredential,
  InvalidBasicAuthUsernameError,
  RegistryCredential,
  TokenCredential
} from "@beep/npm-spec/RegistryCredential"

import { roundTrips } from "./support/fcRuns.ts"

describe("RegistryCredential property floor", () => {
  roundTrips("InvalidBasicAuthUsernameError", InvalidBasicAuthUsernameError)
  roundTrips("TokenCredential", TokenCredential)
  roundTrips("BasicCredential", BasicCredential)
  roundTrips("RegistryCredential", RegistryCredential)
})
