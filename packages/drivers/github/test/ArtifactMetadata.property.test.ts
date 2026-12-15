import { describe } from "@effect/vitest"

import { StorageRecordInput } from "@beep/github/ArtifactMetadata"

import { roundTrips } from "./support/roundTrips.ts"

describe("ArtifactMetadata schema property floor", () => {
  roundTrips({ name: "StorageRecordInput", schema: StorageRecordInput })
})
