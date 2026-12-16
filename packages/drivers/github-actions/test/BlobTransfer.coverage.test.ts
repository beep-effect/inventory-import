import { assert, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import { BlobTransferError } from "@beep/github-actions/BlobTransfer"

it.effect("transfer errors describe the failing direction", () =>
  Effect.sync(() => {
    assert.strictEqual(
      BlobTransferError.make({ reason: "UploadFailed" }).message,
      "Could not upload to the signed blob url"
    )
    assert.strictEqual(
      BlobTransferError.make({ reason: "DownloadFailed" }).message,
      "Could not download from the signed blob url"
    )
  })
)
