import { describe } from "@effect/vitest"

import { BlobTransferError } from "@beep/github-actions/BlobTransfer"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

describe("BlobTransfer property floor", () => {
  roundTrips({ name: "BlobTransferError", schema: BlobTransferError })
})
