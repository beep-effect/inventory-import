import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { UploadEvent } from "@inventory/catalog-domain/Upload/events/UploadEvent.union"

/** One stored form of each of the four events an upload folds, as the event log keeps them. */
const stored: ReadonlyArray<UploadEvent.Encoded> = [
  { _tag: "UploadBegun", organizationId: "org-1", by: "member-1", rows: 149, pieces: 2 },
  { _tag: "UploadFinished", by: "member-1" },
  { _tag: "UploadDiscarded", by: "member-1" },
  { _tag: "UploadExpired", organizationId: "org-1" }
]

describe("the events an upload folds, as they are stored", () => {
  it.effect(
    "reads each stored form as its event and writes it back unchanged",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const read = yield* Effect.forEach(stored, (form) => S.decodeUnknownEffect(UploadEvent)(form), {
        concurrency: 1
      })
      const written = yield* Effect.forEach(read, (event) => S.encodeEffect(UploadEvent)(event), { concurrency: 1 })
      expect(written).toEqual(stored)
    })
  )
})
