import { describe } from "@effect/vitest"

import { ArtifactError, ArtifactItem } from "@beep/github-actions/Artifact"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

describe("Artifact schema property floor", () => {
  roundTrips({ name: "ArtifactError", schema: ArtifactError })
  roundTrips({ name: "ArtifactItem", schema: ArtifactItem })
})
