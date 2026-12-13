import { assert, describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import type { CheckFlushOutcome } from "@beep/github-reporting/CheckDocument"
import { CheckDocument, CheckDocumentError, CheckDocumentStamp } from "@beep/github-reporting/CheckDocument"
import type { ManagedDocumentError } from "@beep/github-reporting/ManagedDocument"
import { ManagedDocument } from "@beep/github-reporting/ManagedDocument"

import { withLayer } from "./support/withLayer.ts"

describe("CheckDocument gaps", () => {
  it.effect("each error names the failed document phase", () =>
    Effect.sync(() => {
      assert.strictEqual(
        CheckDocumentError.make({ kind: "Render" }).message,
        "The check document could not be regenerated from the reported state"
      )
      assert.strictEqual(
        CheckDocumentError.make({ kind: "Read" }).message,
        "Reading the check document's current text failed"
      )
      assert.strictEqual(CheckDocumentError.make({ kind: "Sink" }).message, "Writing the check document failed")
    })
  )

  it.effect(
    "malformed persisted markers fail in the Render phase",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ManagedDocumentError | CheckFlushOutcome> {
      const valid = yield* ManagedDocument.parse({ namespace: "ns", key: "doc", text: "" })
      const rendered = yield* valid.withRegions([["region", "body"]])
      yield* Effect.gen(function* () {
        const doc = yield* CheckDocument
        const error = yield* Effect.flip(doc.flush)
        assert.strictEqual(error.kind, "Render")
      }).pipe(
        withLayer(
          CheckDocument.layer({
            namespace: "ns",
            key: "doc",
            initial: rendered.text + rendered.text,
            render: () => [],
            sink: () => Effect.void
          })
        )
      )
    })
  )

  it.effect(
    "the maximum persisted stamp ignores older later regions",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ManagedDocumentError | CheckDocumentError> {
      const document = yield* ManagedDocument.parse({ namespace: "ns", key: "doc", text: "" })
      const initial = yield* document.withRegions([
        ["new", "new body", { at: "2026-02-01", runId: "20" }],
        ["old", "old body", { at: "2026-01-01", runId: "10" }]
      ])
      yield* Effect.gen(function* () {
        const doc = yield* CheckDocument
        const outcome = yield* doc.flush
        assert.strictEqual(outcome, "Stale")
      }).pipe(
        withLayer(
          CheckDocument.layer({
            namespace: "ns",
            key: "doc",
            initial: initial.text,
            stamp: CheckDocumentStamp.make({ at: "2026-01-15", runId: "15" }),
            render: () => [],
            sink: () => Effect.die(CheckDocumentError.make({ kind: "Sink" }))
          })
        )
      )
    })
  )
})
