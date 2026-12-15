import { describe } from "@effect/vitest"

import { CommitComparison, CommitFile, CommitSummary, FileStatus } from "@beep/github/GitHubCommit"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

describe("GitHubCommit schema property floor", () => {
  roundTrips({ name: "CommitSummary", schema: CommitSummary })
  roundTrips({ name: "FileStatus", schema: FileStatus })
  roundTrips({ name: "CommitFile", schema: CommitFile })
  roundTrips({ name: "CommitComparison", schema: CommitComparison })
})
