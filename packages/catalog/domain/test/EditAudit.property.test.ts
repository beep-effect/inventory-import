import { it } from "@effect/vitest"
import * as O from "effect/Option"
import * as TestSchema from "effect/testing/TestSchema"

import * as ItemEdited from "@inventory/catalog-domain/Item/events/ItemEdited.event"
import { EditAudit } from "@inventory/catalog-domain/Item/values/EditAudit.value"

const audit = new TestSchema.Asserts(EditAudit)
const event = new TestSchema.Asserts(ItemEdited.Event)
const fields = { by: "dana", fields: "{}", version: "e1", aisle: "" }
const old = { _tag: "ItemEdited", ...fields } as const

it("EditAudit generates valid attribution", () => audit.arbitrary().verifyGeneration())
it.effect("an editor acting in person keeps the ownership object", () =>
  audit.encoding().succeedEffect(EditAudit.make({ operator: "" }), {})
)
it.effect("an older edit leaves ownership with the original writer", () =>
  event.decoding().succeedEffect(old, ItemEdited.Event.make({ ...fields, audit: O.none() }))
)
it.effect("an empty audit still belongs to the projection", () =>
  event
    .decoding()
    .succeedEffect(
      { ...old, audit: {} },
      ItemEdited.Event.make({ ...fields, audit: O.some(EditAudit.make({ operator: "" })) })
    )
)
