/**
 * How a file stands after each answer to its upload. Only an answer to the key in use counts, and only an upload known
 * to be gone lets the same file start under another key.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { AttemptAnswer } from "@inventory/catalog-contract/Staging/UploadAttempt.read"
import { UploadKeyReused } from "@inventory/catalog-contract/Staging/UploadAttempt.rejection"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import { nextDelivery } from "@inventory/catalog-domain/Delivery/ChoiceDelivery.rules"
import {
  begun,
  finished,
  notTaken,
  paused,
  resumed,
  started
} from "@inventory/catalog-domain/Delivery/DraftSharing.rules"
import { SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import { Sharing, SharingState } from "@inventory/catalog-domain/Delivery/values/Sharing.value"

const key = UploadKey.make("3f2b8c1e-5d47-4a90-9b6e-0c8a7d21f4b3")
const nextKey = UploadKey.make("9a1d6e52-7c38-4f0b-8e24-b5f3c60d17a9")
const id = ImportId.make("00000000-0000-4000-8000-000000000001")

const drafted = SharedDraft.make({
  draftId: Uuid.make("5c0e7a34-1b62-4d8f-a3c9-27e4f8b61d05"),
  sharing: Sharing.make({ state: SharingState.cases.Private.make({}) }),
  choices: []
})
const uploading = started({ draft: drafted, key })
const stateAfter = (stands: AttemptAnswer["stands"]) =>
  begun({ draft: uploading, key, answer: AttemptAnswer.make({ id, stands }), nextKey }).sharing.state

describe("the answer to a begin", () => {
  // Breaks when the import the key became is forgotten, or a file whose upload is gone can never be sent.
  it("names the upload, the import it became, or that the file starts again", () => {
    const named = { kind: "Uploading", key, uploadId: O.some(id) }
    const again = { kind: "Uploading", key: nextKey, uploadId: O.none() }
    expect([stateAfter("Bound"), stateAfter("Uploading")]).toEqual([named, named])
    expect(stateAfter("Finished")).toEqual({ kind: "Shared", importId: id })
    expect([stateAfter("Discarded"), stateAfter("Expired")]).toEqual([again, again])
  })

  // Breaks when an answer is believed whatever key it was asked with.
  it("changes nothing when it comes for an earlier key", () => {
    const later = begun({ draft: uploading, key, answer: AttemptAnswer.make({ id, stands: "Expired" }), nextKey })
    const late = begun({ draft: later, key, answer: AttemptAnswer.make({ id, stands: "Finished" }), nextKey: key })
    expect(late).toEqual(later)
    expect(finished({ draft: later, key, importId: id })).toEqual(later)
    expect(notTaken({ draft: later, key, reason: UploadKeyReused.make({}) })).toEqual(later)
  })
})

describe("sharing a file", () => {
  // Breaks when a second press gives a file under way another key.
  it("keeps the key it was first started with", () => {
    expect(started({ draft: uploading, key: nextKey })).toEqual(uploading)
  })

  // Breaks when a pause loses where the file stood, or lets a request through.
  it("sends nothing while it is paused, and goes on where it stood", () => {
    const pausing = paused(uploading)
    expect(nextDelivery(pausing)).toEqual({ kind: "Rest", why: "Paused" })
    expect(nextDelivery(resumed(pausing))).toEqual({ kind: "Upload", key })
  })

  // Breaks when a file the server refused is sent over and over.
  it("rests once the server will not take the file", () => {
    const refused = notTaken({ draft: uploading, key, reason: UploadKeyReused.make({}) })
    expect(nextDelivery(refused)).toEqual({ kind: "Rest", why: "Waiting" })
  })
})
