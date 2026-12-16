import { describe } from "@effect/vitest"

import { GitHubTokenError, GitHubTokenErrorReason } from "@beep/github-actions/GitHubToken"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

describe("GitHubToken schema property floor", () => {
  roundTrips({ name: "GitHubTokenError", schema: GitHubTokenError })
  roundTrips({ name: "GitHubTokenErrorReason", schema: GitHubTokenErrorReason })
})
