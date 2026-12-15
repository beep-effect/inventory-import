import { describe } from "@effect/vitest"

import { CommentOnceResult, IssueInfo, LinkedIssue } from "@beep/github/GitHubIssue"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

describe("GitHubIssue property floor", () => {
  roundTrips({ name: "IssueInfo", schema: IssueInfo })
  roundTrips({ name: "LinkedIssue", schema: LinkedIssue })
  roundTrips({ name: "CommentOnceResult", schema: CommentOnceResult })
})
