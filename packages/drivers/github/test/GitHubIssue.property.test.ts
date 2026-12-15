import { describe } from "@effect/vitest"

import { CommentOnceResult, IssueInfo, LinkedIssue } from "@beep/github/GitHubIssue"

import { roundTrips } from "./support/roundTrips.ts"

describe("GitHubIssue property floor", () => {
  roundTrips({ name: "IssueInfo", schema: IssueInfo })
  roundTrips({ name: "LinkedIssue", schema: LinkedIssue })
  roundTrips({ name: "CommentOnceResult", schema: CommentOnceResult })
})
