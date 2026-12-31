/**
 * What the record, the kept file and the database say together, and the words for a worker that refuses.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { Command } from "@inventory/catalog-local/Draft"

import {
  Recovery,
  chooseAgain,
  notSaved,
  recover,
  whyFailed,
  whyUnopened
} from "../../../src/web/Offline/Recovery.rules.ts"
import { Handover } from "../../../src/web/Offline/values/Handover.value.ts"
import { Prepared } from "../../../src/web/Offline/values/Prepared.value.ts"
import { preparedRow } from "../support/device.ts"
import { draftWith, sharedImport as importId } from "../support/offlineDraft.ts"

const file = new File(["sku\n"], "yard.csv")
const handover = O.some(Handover.make({ importId, opening: 0, omitted: 0, resultRead: false, removed: false }))

interface Case {
  readonly found: string
  readonly is: Recovery["_tag"]
  /** The record says that nothing was saved yet. */
  readonly unread?: true
  /** The record says that the copy was about to go. */
  readonly leaving?: true
  readonly names: "the draft" | "nothing" | "another draft"
  readonly file?: "gone"
  readonly draft?: "gone"
}

describe("the three stores of the offline page", () => {
  // Breaks when any one answer changes: a cleared draft read as a file still to be read, or a draft left out of sight.
  it.effect.each<Case>([
    { found: "a draft with its file", names: "the draft", is: "Open" },
    { found: "a draft whose file is gone", file: "gone", names: "the draft", is: "Open" },
    { found: "a draft whose copy was about to go", leaving: true, names: "the draft", is: "Open" },
    { found: "a draft the record does not name", names: "nothing", unread: true, is: "Repair" },
    { found: "a draft where the record names another", names: "another draft", is: "Mismatch" },
    { found: "a draft where the record names an unread file", names: "another draft", unread: true, is: "Repair" },
    { found: "nothing anywhere", names: "nothing", unread: true, file: "gone", draft: "gone", is: "Nothing" },
    { found: "a file that was never read", names: "the draft", unread: true, draft: "gone", is: "ReadFile" },
    {
      found: "a file that was never read and is gone",
      names: "the draft",
      unread: true,
      file: "gone",
      draft: "gone",
      is: "FileGone"
    },
    { found: "a cleared draft with its file", names: "the draft", draft: "gone", is: "Lost" },
    { found: "a cleared draft and a cleared file", names: "the draft", file: "gone", draft: "gone", is: "Lost" },
    {
      found: "a copy let go before its file was",
      names: "the draft",
      leaving: true,
      draft: "gone",
      is: "Finish"
    }
  ])(
    "$found is $is",
    Effect.fnUntraced(function* (input): Effect.fn.Return<void> {
      const draft = yield* draftWith({ reviewing: true, presses: [] })
      const other = yield* draftWith({ reviewing: true, presses: [] })
      const { row } = yield* preparedRow({ draftId: draft.source.id })
      const named = {
        nothing: O.none<string>(),
        "another draft": O.some(other.source.id),
        "the draft": O.some(draft.source.id)
      }
      const seen = recover({
        row: Prepared.make(
          Struct.assign(row, {
            file: named[input.names],
            leaving: input.leaving === true,
            revision: O.liftPredicate(0, () => input.unread !== true)
          })
        ),
        file: O.liftPredicate(file, () => input.file !== "gone"),
        draft: O.liftPredicate(draft, () => input.draft !== "gone")
      })
      expect(Recovery.$is(input.is)(seen)).toBe(true)
    })
  )

  // Breaks when the record's import or file name is dropped: the person cannot find the shared work again.
  it.effect(
    "say which draft was cleared and which import has it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { row } = yield* preparedRow({ draftId: importId })
      const named = Prepared.make(Struct.assign(row, { fileName: O.some("bay.xlsx"), handover }))
      expect(recover({ row: named, file: O.none(), draft: O.none() })).toMatchObject({
        lost: { draftId: importId, fileName: O.some("bay.xlsx"), importId: O.some(importId) }
      })
      // A record from an earlier build has no name, and the kept file still does.
      expect(recover({ row, file: O.some(file), draft: O.none() })).toMatchObject({
        lost: { fileName: O.some("yard.csv"), importId: O.none() }
      })
    })
  )
})

describe("a cleared draft whose import was removed online", () => {
  // Breaks when the import is still named: the person would be sent to a page that is gone, and keep no file.
  it.effect(
    "names no import",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { row } = yield* preparedRow({ draftId: importId })
      const gone = O.map(handover, (known) => Handover.make(Struct.assign(known, { removed: true })))
      const named = Prepared.make(Struct.assign(row, { handover: gone }))
      expect(recover({ row: named, file: O.none(), draft: O.none() })).toMatchObject({
        lost: { importId: O.none(), removed: true }
      })
    })
  )
})

describe("the refusal of a file that was let go", () => {
  const refusal = (todo: string) => FileProblem.make({ kind: "Unreadable", fileName: "a.csv", problem: "No.", todo })

  // Breaks when a reader that did not load only asks for a connection: the file is gone, and nothing says so.
  it("always ends in choosing the file again, and says it once", () => {
    const todo = (words: string) => chooseAgain({ problem: refusal(words), noNewFiles: false }).todo
    expect(todo("Reload the page.")).toBe("Reload the page. Then choose the file again.")
    expect(todo("Split it, and choose it again.")).toBe("Split it, and choose it again.")
  })

  // Breaks when a browser that takes no new file asks for one: the page it leads to has no file choice.
  it("ends in the online import where this browser takes no new file", () => {
    const problem = refusal("Split it, and choose it again.")
    expect(chooseAgain({ problem, noNewFiles: true }).todo).toBe(
      "With edit access, you can import the file online. If something in the file has to change, the online import says what."
    )
    const unsaved = (noNewFiles: boolean) => notSaved({ fileName: "a.csv", wasRead: true, noNewFiles }).todo
    expect([unsaved(true), unsaved(false)]).toEqual([
      "With edit access, you can import the file online.",
      "Free some space, then choose the file again."
    ])
  })
})

describe("the record of a prepared browser", () => {
  // Breaks when the name has no default: after an update nobody could open their work.
  it.effect(
    "opens without a file name when an earlier build wrote it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const { row } = yield* preparedRow({ draftId: importId })
      const written = yield* S.encodeEffect(Prepared)(row)
      const read = yield* S.decodeEffect(Prepared)(Struct.omit(written, ["fileName"]))
      assertNone(read.fileName)
      assertSome(read.file, importId)
    })
  )

  // Breaks when a record refuses what a later build added, as the name was: a tab still open from before would lock.
  it.effect(
    "opens with what a later build added to it, and passes over that",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const { row } = yield* preparedRow({ draftId: importId })
      const written = yield* S.encodeEffect(Prepared)(row)
      const read = yield* S.decodeUnknownEffect(Prepared)({ ...written, addedLater: "bay.xlsx" })
      expect(read).toEqual(row)
    })
  )
})

describe("the reason a worker gives", () => {
  const read = Command.cases.Read.make({})
  const edit = Command.cases.Continue.make({ id: importId, revision: 0 })

  // Breaks when a newer build's work is called broken, or a refused change is said to have lost the last save.
  it("is told as what the person can do about it", () => {
    expect(whyUnopened("Newer").reason).toBe("Newer")
    expect(whyUnopened("NotUpgraded").reason).toBe("NotUpgraded")
    expect(whyUnopened("NotOpened").reason).toBe("Unopened")
    expect(whyFailed({ because: "Full", command: read }).reason).toBe("Full")
    expect(whyFailed({ because: "Full", command: edit }).reason).toBe("Save")
    expect(whyFailed({ because: "Unreadable", command: read }).reason).toBe("Unopened")
    expect(whyFailed({ because: "Unreadable", command: edit }).reason).toBe("Unopened")
  })
})
