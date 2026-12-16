import { describe } from "@effect/vitest"

import {
  DetachedLogUnavailableError,
  DetachedNotReadyError,
  DetachedSignalFailedError,
  DetachedSpawnFailedError,
  InvalidPidError,
  MissingProcessIdError,
  ProcessId
} from "@beep/github-actions/DetachedProcess"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

describe("DetachedProcess schema property floor", () => {
  roundTrips({ name: "MissingProcessIdError", schema: MissingProcessIdError })
  roundTrips({ name: "DetachedLogUnavailableError", schema: DetachedLogUnavailableError })
  roundTrips({ name: "DetachedSpawnFailedError", schema: DetachedSpawnFailedError })
  roundTrips({ name: "InvalidPidError", schema: InvalidPidError })
  roundTrips({ name: "DetachedSignalFailedError", schema: DetachedSignalFailedError })
  roundTrips({ name: "DetachedNotReadyError", schema: DetachedNotReadyError })
  roundTrips({ name: "ProcessId", schema: ProcessId })
})
