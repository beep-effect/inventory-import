import { expect, it } from "@effect/vitest"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { Keeping } from "@inventory/client/Keeping.schema"
import { PredictAt, Sent } from "@inventory/client/Model.schema"
import { ReadFrame } from "@inventory/client/ReadFrame.schema"

it("generates valid press and prediction metadata", () => {
  new TestSchema.Asserts(Sent).arbitrary().verifyGeneration()
  new TestSchema.Asserts(PredictAt).arbitrary().verifyGeneration()
})

it("generates valid entry and caught-up read frames", () => {
  new TestSchema.Asserts(ReadFrame).arbitrary().verifyGeneration()
  new TestSchema.Asserts(ReadFrame.cases.Entry).arbitrary().verifyGeneration()
  new TestSchema.Asserts(ReadFrame.cases.CaughtUp).arbitrary().verifyGeneration()
})

it("describes command and prediction metadata where the fields are used", () => {
  expect(S.resolveAnnotationsKey(Sent.fields.commandId)?.description).toBe("The id made once for this press")
  expect(S.resolveAnnotationsKey(PredictAt.fields.now)?.description).toBe("When the press was made")
  expect(S.resolveAnnotationsKey(PredictAt.fields.version)?.description).toBe(
    "The key's version before this predicted command"
  )
  expect(S.resolveAnnotationsKey(PredictAt.fields.commandId)?.description).toBe("The id sent with this press")
  expect(S.resolveAnnotationsKey(PredictAt.fields.member)?.description).toBe(
    "The page member who supplies the prediction actor"
  )
})

it("describes what the entry identifies and when its event is covered", () => {
  expect(S.resolveAnnotationsKey(ReadFrame.cases.Entry.fields.commandId)?.description).toBe(
    "The command that produced this event"
  )
  expect(S.resolveAnnotationsKey(ReadFrame.cases.Entry.fields.seq)?.description).toBe(
    "The event position the watched snapshot cursor must reach"
  )
})

it("keeps the names its schemas had before they moved, and names Keeping by its package", () => {
  expect(S.resolveAnnotations(Sent)?.identifier).toBe("@inventory/client/Model/Sent")
  expect(S.resolveAnnotations(PredictAt)?.identifier).toBe("@inventory/client/Model/PredictAt")
  expect(S.resolveAnnotations(ReadFrame)?.identifier).toBe("@inventory/client/Model/ReadFrame")
  expect(S.resolveAnnotations(Keeping)?.identifier).toBe("@inventory/client/Api/Keeping")
})
