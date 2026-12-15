import { describe } from "@effect/vitest"

import { ReleaseAsset, ReleaseInfo } from "@beep/github/GitHubRelease"

import { roundTrips } from "./support/roundTrips.ts"

describe("GitHubRelease property floor", () => {
  roundTrips({ name: "ReleaseInfo", schema: ReleaseInfo })
  roundTrips({ name: "ReleaseAsset", schema: ReleaseAsset })
})
