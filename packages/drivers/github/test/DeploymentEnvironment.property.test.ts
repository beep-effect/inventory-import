import { describe } from "@effect/vitest"

import { DeploymentEnvironmentInfo } from "@beep/github/DeploymentEnvironment"

import { roundTrips } from "./support/roundTrips.ts"

describe("DeploymentEnvironment schema property floor", () => {
  roundTrips({ name: "DeploymentEnvironmentInfo", schema: DeploymentEnvironmentInfo })
})
