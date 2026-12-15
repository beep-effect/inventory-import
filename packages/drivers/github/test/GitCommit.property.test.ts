import { describe } from "@effect/vitest"

import { CommitRef, FileChange, FileContent, FileDeletion, FileMode } from "@beep/github/GitCommit"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

describe("GitCommit schema property floor", () => {
  roundTrips({ name: "FileMode", schema: FileMode })
  roundTrips({ name: "FileContent", schema: FileContent })
  roundTrips({ name: "FileDeletion", schema: FileDeletion })
  roundTrips({ name: "FileChange", schema: FileChange })
  roundTrips({ name: "CommitRef", schema: CommitRef })
})
