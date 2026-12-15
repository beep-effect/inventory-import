import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as S from "effect/Schema"

import * as UploadBegun from "@inventory/catalog-domain/Upload/events/UploadBegun.event"
import * as UploadDiscarded from "@inventory/catalog-domain/Upload/events/UploadDiscarded.event"
import * as UploadExpired from "@inventory/catalog-domain/Upload/events/UploadExpired.event"
import * as UploadFinished from "@inventory/catalog-domain/Upload/events/UploadFinished.event"

import { UploadEvent } from "../src/Upload/events/UploadEvent.union.ts"

/** One of each of the four events an upload folds. */
const events: ReadonlyArray<UploadEvent> = [
  UploadBegun.Event.make({ organizationId: "org-1", by: "member-1", rows: 149, pieces: 2 }),
  UploadFinished.Event.make({ by: "member-1" }),
  UploadDiscarded.Event.make({ by: "member-1" }),
  UploadExpired.Event.make({ organizationId: "org-1" })
]

describe("the events an upload folds, as they are stored", () => {
  it("writes each event in its stored form and reads that form back as the same event", () => {
    const stored: ReadonlyArray<UploadEvent.Encoded> = A.map(events, S.encodeSync(UploadEvent))
    expect(A.map(stored, S.decodeUnknownSync(UploadEvent))).toEqual(events)
  })
})
