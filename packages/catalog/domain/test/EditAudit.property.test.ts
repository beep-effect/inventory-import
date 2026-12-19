import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { UnknownValue } from "@beep/schema/Wire"

import * as ItemEdited from "@inventory/catalog-domain/Item/events/ItemEdited.event"
import { EditAudit } from "@inventory/catalog-domain/Item/values/EditAudit.value"

const audit = new TestSchema.Asserts(EditAudit)
const fields = { by: "dana", fields: "{}", version: "e1", aisle: "" }
// An edit as the event store holds it: one stored before the projection owned its line has no `audit` key.
const older = '{"_tag":"ItemEdited","by":"dana","fields":"{}","version":"e1","aisle":""}'
const withEmptyAudit = '{"_tag":"ItemEdited","by":"dana","fields":"{}","version":"e1","aisle":"","audit":{}}'
const storedEdit = (json: string) =>
  UnknownValue.FromJson.decodeEffect(json).pipe(Effect.flatMap(ItemEdited.Event.decodeUnknownEffect))

it("EditAudit generates valid attribution", () => audit.arbitrary().verifyGeneration())
it.effect("an editor acting in person keeps the ownership object", () =>
  audit.encoding().succeedEffect(EditAudit.make({ operator: "" }), {})
)
it.effect(
  "an older edit leaves ownership with the original writer",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const edit = yield* storedEdit(older)
    expect(edit).toEqual(ItemEdited.Event.make({ ...fields, audit: O.none() }))
  })
)
it.effect(
  "an empty audit still belongs to the projection",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const edit = yield* storedEdit(withEmptyAudit)
    expect(edit).toEqual(ItemEdited.Event.make({ ...fields, audit: O.some(EditAudit.make({ operator: "" })) }))
  })
)
