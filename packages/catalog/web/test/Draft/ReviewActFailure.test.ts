/**
 * The production Review presenters explain who can act on a row or group.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as English from "@beep/locale/English"
import * as Formatters from "@beep/locale/Formatters"
import { readerTags } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"
import { wordsFor } from "@beep/locale/Words"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import { NotYourStep } from "@inventory/catalog-domain/Review/Review.rejection"
import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
import { noLevel } from "@inventory/catalog-domain/values/Level.value"
import {
  installReviewActFailures,
  readerActFailure,
  sayReviewActFailure
} from "@inventory/catalog-web/Draft/ReviewActFailure.rules"
import { outcomeOf } from "@inventory/catalog-web/Draft/ReviewActOutcome.rules"
import { sayError } from "@inventory/client/SayError.rules"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

const viewer = Member.make({
  id: MemberId.make("mem_dana"),
  name: "Dana Whitfield",
  role: "viewer",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Prairie"
})

it("explains who can make a queued row decision or undo a group step", () => {
  installReviewActFailures()
  const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60")
  const row = DecideRow.Command.make({
    importId,
    row: RowId.make("row-7.2"),
    step: "leave-out",
    sawGroup: 1,
    covered: false,
    asItReads: false,
    opening: 0,
    saw: 0,
    sawUndone: 0,
    flags: '{"out":true}',
    madeOn: 0,
    label: "Leave out"
  })
  const undo = UndoGroup.Command.make({ importId, step: "earlier-group", undo: 1, opening: 0, seen: 2 })
  const denied = NotPermitted.make({ required: "editor" })
  const said = sayError(denied, { fields: {} })
  expect(said.title).toBe("Your role does not allow this")
  expect(said.sentence).toBe("Ask an admin in your organization for the editor role.")
  expect(sayReviewActFailure({ command: row, rejection: denied })).toMatchObject({
    title: "Your role does not allow this",
    sentence: "Row 7.2. Ask an admin in your organization for the editor role."
  })
  // The page knows who reads it: the sentence is the one the API refuses a role with.
  const toViewer = readerActFailure({ reader: English.words, member: O.some(viewer) })
  expect(toViewer({ command: row, rejection: denied })).toMatchObject({
    title: "Your role does not allow this",
    sentence: "Row 7.2. You are a viewer in Prairie. This needs the editor role: ask an admin there."
  })
  // The page still holds the role from before it was lowered: it is not given as the reason.
  const editor = Member.make(Struct.assign(viewer, { role: "editor" as const }))
  const toEditor = readerActFailure({ reader: English.words, member: O.some(editor) })
  expect(toEditor({ command: row, rejection: denied }).sentence).toBe(
    "Row 7.2. Ask an admin in your organization for the editor role."
  )
  const spanish = wordsFor(
    Formatters.make(Reader.make(Struct.assign(English.formatters.reader, { tag: readerTags.spanish })))
  )
  const inSpanish = readerActFailure({ reader: spanish, member: O.some(viewer) })({ command: row, rejection: denied })
  expect(inSpanish.title).toBe("Tu rol no permite esta acción")
  expect(inSpanish.sentence).toMatch(/^Fila 7\.2\. Tiene el rol de .+ en Prairie\. Esto requiere el rol de /)
  // Any other refusal keeps the title of a decision that was not saved.
  expect(sayReviewActFailure({ command: undo, rejection: NotYourStep.make({}) })).toMatchObject({
    title: "The review decision was not saved",
    sentence:
      "The group decision was not undone. You can only undo your own steps that are still in effect. If someone else took this step, they need to undo it."
  })
})

it("says a refused group decision did not happen before it names it", () => {
  const command = DecideGroup.Command.make({
    importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60"),
    step: "press-2",
    label: "2 rows left out",
    opening: 0,
    madeOn: 0,
    seen: 0,
    count: 2,
    patch: '[{"kind":"LeaveOut"}]',
    rows: '[["row-2"],["row-3"]]'
  })
  expect(sayReviewActFailure({ command, rejection: NotPermitted.make({ required: "editor" }) }).sentence).toBe(
    "Not saved: 2 rows left out. Ask an admin in your organization for the editor role."
  )
})

it.effect(
  "says another person took the exact step when the refusal carries that fact",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    installReviewActFailures()
    const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60")
    const group = UndoGroup.Command.make({ importId, step: "earlier-group", undo: 1, opening: 0, seen: 2 })
    const row = UndoRowStep.Command.make({
      importId,
      row: RowId.make("row-7.2"),
      undo: 1,
      step: "earlier-row",
      sawGroup: 0,
      covered: false,
      madeOn: 0,
      sawUndone: 0,
      opening: 0,
      next: noLevel,
      below: ""
    })
    const sent = yield* NotYourStep.encodeEffect(NotYourStep.make({ otherAuthor: true }))
    const unavailable = yield* NotYourStep.decodeEffect(Struct.omit(sent, ["otherAuthor"]))
    expect(unavailable.otherAuthor).toBe(false)
    const rejection = yield* NotYourStep.decodeEffect(sent)
    expect(sayReviewActFailure({ command: group, rejection }).sentence).toBe(
      "The group decision was not undone. Someone else took this step. You can only undo your own steps."
    )
    expect(sayReviewActFailure({ command: row, rejection }).sentence).toBe(
      "Row 7.2 was not undone. Someone else took this step. You can only undo your own steps."
    )
    expect(outcomeOf("GroupUndo", rejection)).toBe("NotSaved")
    expect(outcomeOf("RowUndo", rejection)).toBe("NotSaved")
  })
)
