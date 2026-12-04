/**
 * What the screen says once a group's undo has landed (explorations/alchemy-domain, "Group undo, changed row" and "A
 * warning before a group's undo"; decisions/2026-11-30-review-names-who-changed-a-row-on-the-row-and-after-a-group-undo):
 * each row of the group that another person changed after the group keeps that decision whole, and is named with the
 * name recorded at that person's press, "Row 14 was changed by Dana and stays", or without the name where none was
 * recorded, "Row 14 was changed and stays".
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { readerTags } from "@beep/locale/LocaleTag"

import { staysAfterUndo, staysAfterUndoFor } from "@inventory/catalog-web/Draft/UndoStays.rules"
import { readerLanguage, readerWording } from "@inventory/client/Reader.atoms"

const ana = "member-ana"
const dana = "member-dana"

/** The read before the undo: Ana's group of rows 12 to 14, change 5. */
const before = {
  groups: [
    {
      step: "group-ana",
      change: 5,
      madeOn: 1,
      by: ana,
      parts: [{ rows: ["row-12", "row-13", "row-14"] }]
    }
  ]
}

/** The read after the undo: Dana changed row 14 at change 6, after the group. */
const after = {
  own: { "row-14": { change: 6, madeOn: 1, by: dana } },
  namesByChange: { "5": "Ana Ruiz", "6": "Dana Whitfield" }
}

describe("staysAfterUndo", () => {
  it("names the row another person changed after the group, with the name recorded at their press", () => {
    expect(staysAfterUndo({ before, after, undone: 5, me: ana })).toStrictEqual([
      "Row 14 was changed by Dana Whitfield and stays"
    ])
  })

  it("says nothing of a row the person undoing changed themselves", () => {
    expect(
      staysAfterUndo({
        before,
        after: { ...after, own: { "row-14": { ...after.own["row-14"], by: ana } } },
        undone: 5,
        me: ana
      })
    ).toStrictEqual([])
  })

  it("says nothing of a row whose own decision was made before the group: it was not changed on top of it", () => {
    expect(
      staysAfterUndo({
        before,
        after: { ...after, own: { "row-14": { ...after.own["row-14"], change: 4 } } },
        undone: 5,
        me: ana
      })
    ).toStrictEqual([])
  })

  it("says nothing of a row outside the undone group", () => {
    expect(
      staysAfterUndo({
        before,
        after: { ...after, own: { "row-20": after.own["row-14"] } },
        undone: 5,
        me: ana
      })
    ).toStrictEqual([])
  })

  it("says the sentence without the name for a row whose change has no recorded name", () => {
    // A change saved before #407 carries no name (decisions/2026-11-30-an-undo-sentence-with-no-recorded-name-drops-only-the-name).
    expect(staysAfterUndo({ before, after: { ...after, namesByChange: {} }, undone: 5, me: ana })).toStrictEqual([
      "Row 14 was changed and stays"
    ])
  })

  it("names the rows it can and drops only the name where none was recorded", () => {
    const two = {
      own: {
        "row-14": after.own["row-14"],
        "row-12": { change: 7, madeOn: 1, by: "member-marcus" }
      },
      namesByChange: after.namesByChange
    }
    expect(staysAfterUndo({ before, after: two, undone: 5, me: ana })).toStrictEqual([
      "Row 12 was changed and stays",
      "Row 14 was changed by Dana Whitfield and stays"
    ])
  })

  it("names each changed row in the file's order", () => {
    const two = {
      own: {
        "row-14": after.own["row-14"],
        "row-12": { change: 7, madeOn: 1, by: "member-marcus" }
      },
      namesByChange: { ...after.namesByChange, "7": "Marcus Oyelaran" }
    }
    expect(staysAfterUndo({ before, after: two, undone: 5, me: ana })).toStrictEqual([
      "Row 12 was changed by Marcus Oyelaran and stays",
      "Row 14 was changed by Dana Whitfield and stays"
    ])
  })

  it("words the same named and unnamed changes for the active Spanish reader", () => {
    const registry = AtomRegistry.make()
    registry.set(readerLanguage, readerTags.spanish)
    const words = registry.get(readerWording)
    const two = {
      own: {
        "row-14": after.own["row-14"],
        "row-12": { change: 7, madeOn: 1, by: "member-marcus" }
      },
      namesByChange: after.namesByChange
    }
    expect(staysAfterUndoFor(words)({ before, after: two, undone: 5, me: ana })).toStrictEqual([
      "La fila 12 se modificó y permanece",
      "La fila 14 fue modificada por Dana Whitfield y permanece"
    ])
    registry.dispose()
  })
})
