import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import * as ItemEdited from "@inventory/catalog-domain/Item/events/ItemEdited.event"
import { EditAudit } from "@inventory/catalog-domain/Item/values/EditAudit.value"

const audit = new TestSchema.Asserts(EditAudit)
const event = new TestSchema.Asserts(ItemEdited.Event)
const fields = { by: "dana", fields: "{}", version: "e1", aisle: "" }
const older = ItemEdited.Event.make({ ...fields, audit: O.none() })
// An edit stored before the projection owned its line: the encoded event has no `audit` key.
const stored = ItemEdited.Event.encodeEffect(older)

it("EditAudit generates valid attribution", () => audit.arbitrary().verifyGeneration())
it.effect("an editor acting in person keeps the ownership object", () =>
  audit.encoding().succeedEffect(EditAudit.make({ operator: "" }), {})
)
it.effect(
  "an older edit leaves ownership with the original writer",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const old = yield* stored
    expect(Object.hasOwn(old, "audit")).toBe(false)
    yield* event.decoding().succeedEffect(old, older)
  })
)
it.effect("an empty audit still belongs to the projection", () =>
  stored.pipe(
    Effect.flatMap((old) =>
      event
        .decoding()
        .succeedEffect(
          { ...old, audit: {} },
          ItemEdited.Event.make({ ...fields, audit: O.some(EditAudit.make({ operator: "" })) })
        )
    )
  )
)
