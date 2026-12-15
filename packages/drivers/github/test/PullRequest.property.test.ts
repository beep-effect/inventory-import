import { describe } from "@effect/vitest"

import {
  MergeMethod,
  MergeQueueEntry,
  MergeQueueEntryState,
  PullRequestInfo,
  UpsertedPullRequest
} from "@beep/github/PullRequest"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

describe("PullRequest schema round trips", () => {
  roundTrips({ name: "MergeMethod", schema: MergeMethod })
  roundTrips({ name: "PullRequestInfo", schema: PullRequestInfo })
  roundTrips({ name: "UpsertedPullRequest", schema: UpsertedPullRequest })
  roundTrips({ name: "MergeQueueEntryState", schema: MergeQueueEntryState })
  roundTrips({ name: "MergeQueueEntry", schema: MergeQueueEntry })
})
