import { describe } from "@effect/vitest"

import { CommitComparison, CommitFile, CommitSummary, FileStatus } from "@beep/github/GitHubCommit"

import { roundTrips } from "./support/roundTrips.ts"

describe("GitHubCommit schema property floor", () => {
  roundTrips({ name: "CommitSummary", schema: CommitSummary })
  roundTrips({ name: "FileStatus", schema: FileStatus })
  roundTrips({ name: "CommitFile", schema: CommitFile })
  roundTrips({ name: "CommitComparison", schema: CommitComparison })
})
