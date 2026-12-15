import { describe } from "@effect/vitest"

import { AppIdentity, BotIdentity, GitHubAppError, Installation, InstallationToken } from "@beep/github/GitHubApp"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

describe("GitHubApp schema property floor", () => {
  roundTrips({ name: "GitHubAppError", schema: GitHubAppError })
  roundTrips({ name: "InstallationToken", schema: InstallationToken })
  roundTrips({ name: "BotIdentity", schema: BotIdentity })
  roundTrips({ name: "AppIdentity", schema: AppIdentity })
  roundTrips({ name: "Installation", schema: Installation })
})
