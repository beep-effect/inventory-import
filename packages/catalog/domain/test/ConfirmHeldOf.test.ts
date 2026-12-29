/**
 * Whether a confirm of an import is still being written, told from the model's state and the change its draft row was
 * written at. The one thing not to break: a state read just before a reopen never closes the reopened import again.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { confirmHeldOf } from "@inventory/catalog-domain/Confirm/StillWriting.rules"
import { ConfirmHeld } from "@inventory/catalog-domain/Confirm/values/ConfirmHeld.value"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"

const press = ConfirmId.make("0193a000-0000-4000-8000-000000000001")
const another = ConfirmId.make("0193a000-0000-4000-8000-000000000002")

/** The model's state of an import whose confirm was its change 4. */
const imported = O.some(
  ImportState.Imported.make({
    organizationId: "org-1",
    rows: 3,
    confirms: 1,
    matching: 0,
    columns: "sku=A",
    changes: 4,
    confirmedAt: 4,
    confirmedPlan: O.some(press),
    writtenAt: 0,
    tookBackAt: 0,
    walkedAt: 0,
    inForce: 3,
    keptEarlier: 0,
    replaced: 0,
    standing: 1,
    lastGroup: 0,
    topGroup: 0,
    created: 3,
    updated: 0,
    already: 0,
    notImported: 0
  })
)
const writing = ConfirmHeld.cases.Writing.make({})
const notHeld = ConfirmHeld.cases.NotHeld.make({})

describe("a confirm of an import whose draft row reads open", () => {
  it("is being written where the model is ahead of the draft row", () => {
    expect(confirmHeldOf({ change: 3, state: imported, waiting: [another, press] })).toEqual(writing)
  })

  it("is held the same where the model has it written and only the draft row is behind", () => {
    const written = O.map(imported, (state) => ImportState.Imported.make(Struct.assign(state, { writtenAt: 4 })))
    expect(confirmHeldOf({ change: 3, state: written, waiting: [press] })).toEqual(writing)
  })

  it("is not being written where the draft row was reopened after it", () => {
    expect(confirmHeldOf({ change: 5, state: imported, waiting: [press] })).toEqual(notHeld)
  })

  it("is not being written where the press does not wait, or the model has no record of the import", () => {
    expect(confirmHeldOf({ change: 3, state: imported, waiting: [another] })).toEqual(notHeld)
    expect(confirmHeldOf({ change: 3, state: O.none(), waiting: [press] })).toEqual(notHeld)
  })
})
