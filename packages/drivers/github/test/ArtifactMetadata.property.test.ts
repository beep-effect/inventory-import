import { describe } from "@effect/vitest"

import { StorageRecordInput } from "@beep/github/ArtifactMetadata"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

describe("ArtifactMetadata schema property floor", () => {
  roundTrips({ name: "StorageRecordInput", schema: StorageRecordInput })
})
