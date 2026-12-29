/**
 * A decision refused for the role stays unsaved after the role is given back: the old refusal is not said any more,
 * nothing is sent by itself, and the person saves it or lets it go.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { vi } from "vitest"

import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import { GroupedAfter } from "@inventory/catalog-domain/Review/Review.rejection"
import { lineGroups } from "@inventory/catalog-web/Draft/LeftOver.rules"
import { LinePick } from "@inventory/catalog-web/Draft/values/LinePick.value"
import { importReviewOf } from "@inventory/catalog-web/Import/Imports.atoms"
import {
  dismissLiveReviewRefusalOf,
  followLiveReviewOf,
  liveReviewHistoryOf,
  liveReviewLinesOf,
  liveReviewPressOf,
  liveReviewRefusalsOf,
  liveReviewWaitingOf,
  onceActsAnswered,
  resendLiveReviewRefusalOf,
  settleLiveReviewOf
} from "@inventory/catalog-web/Review/LiveReview.atoms"
import { memberSource } from "@inventory/client/Member.atoms"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { Act } from "@inventory/review/Draft/values/Act.value"
import { ActPart } from "@inventory/review/Draft/values/ActPart.value"
import { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"

import { modelWorld } from "../support/modelWorld.ts"
import { installTabStorage } from "../support/tabStorage.ts"

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60")
const ana = Member.make({
  id: MemberId.make("mem_ana"),
  name: "Ana",
  role: "editor",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Prairie"
})
const ben = Member.make(Struct.assign(ana, { id: MemberId.make("mem_ben"), name: "Ben" }))
const table = StagedTable.make({
  fileName: "items.csv",
  kind: "Csv",
  sheet: O.none(),
  headerRowNumber: 1,
  columns: [{ index: 0, letter: "A", label: "SKU" }],
  rows: A.map([2, 3, 4, 5, 6], (rowNumber) => ({
    rowNumber,
    cells: [StagedCell.make({ text: `HB-${rowNumber}`, shown: O.none() })]
  })),
  notes: []
})
const leftOut = ReviewDecision.make({ place: { kind: "LeftOut", wasKept: false } })
const leaveOut = (row: number) =>
  Act.cases.Row.make({
    type: "Row",
    step: `leave-out-${row}`,
    row: `row-${row}`,
    label: `Leave out row ${row}`,
    decision: leftOut
  })
const leaveOutRow = leaveOut(2)
const leaveOutBoth = ({ rows, label }: { readonly rows: ReadonlyArray<string>; readonly label: string }) =>
  Act.cases.Group.make({
    type: "Group",
    step: label,
    parts: [ActPart.make({ patch: { kind: "LeaveOut" }, rows })],
    count: rows.length,
    label,
    notice: O.none()
  })
const leaveOutTwo = leaveOutBoth({ rows: ["row-3", "row-4"], label: "Leave out 2" })
const leaveOutTwoMore = leaveOutBoth({ rows: ["row-5", "row-6"], label: "Leave out 2 more" })
const denied = () => Effect.fail(NotPermitted.make({ required: "editor" }))

interface Page {
  readonly registry: AtomRegistry.AtomRegistry
}

/** Keeps an atom read for the test. */
const watched = <A>({ registry, atom }: Page & { readonly atom: Atom.Atom<A> }) =>
  Effect.acquireRelease(
    Effect.sync(() => registry.mount(atom)),
    (release) => Effect.sync(release)
  )

/** The refused decisions' import, with the pages the test opens on it. */
const scene = Effect.gen(function* () {
  yield* installTabStorage()
  const world = yield* modelWorld({ importId, table, owner: ana, members: [ana, ben] })
  const sender = yield* world.memberAs(ana)
  const waits = ({ registry, count }: Page & { readonly count: number }) =>
    AtomRegistry.toStream(registry, liveReviewWaitingOf(importId)).pipe(
      Stream.filter((waiting) => waiting === count),
      Stream.take(1),
      Stream.runDrain
    )
  const opened = Effect.fnUntraced(function* (
    page: Parameters<typeof world.registryOver>[0]
  ): Effect.fn.Return<AtomRegistry.AtomRegistry, never, Scope.Scope> {
    const registry = yield* world.registryOver(page)
    yield* watched({ registry, atom: importReviewOf(importId) })
    yield* AtomRegistry.getResult(registry, importReviewOf(importId), { suspendOnWaiting: true }).pipe(Effect.orDie)
    yield* watched({ registry, atom: liveReviewRefusalsOf(importId) })
    yield* watched({ registry, atom: liveReviewLinesOf(importId) })
    yield* watched({ registry, atom: followLiveReviewOf(importId) })
    return registry
  })
  /** A page that makes these presses while the server refuses its decisions for the role. */
  const refused = Effect.fnUntraced(function* (
    presses: ReadonlyArray<Act>
  ): Effect.fn.Return<AtomRegistry.AtomRegistry, never, Scope.Scope> {
    const registry = yield* opened({ who: ana, client: { ...sender, DecideRow: denied, DecideGroup: denied } })
    A.forEach(presses, (press) => registry.set(liveReviewPressOf(importId), press))
    yield* waits({ registry, count: presses.length })
    yield* onceActsAnswered({ registry, id: importId })
    return registry
  })
  /** A page of this member, each decision delivered to every page as it is saved. */
  const delivered = Effect.fnUntraced(function* (
    who: Member
  ): Effect.fn.Return<AtomRegistry.AtomRegistry, never, Scope.Scope> {
    const client = yield* world.memberAs(who)
    return yield* opened({
      who,
      client: {
        ...client,
        DecideRow: (...args: Parameters<typeof client.DecideRow>) =>
          Effect.tap(client.DecideRow(...args), () => world.drain),
        DecideGroup: (...args: Parameters<typeof client.DecideGroup>) =>
          Effect.tap(client.DecideGroup(...args), () => world.drain)
      }
    })
  })
  /** Her page opened again as an editor. */
  const editorAgain = delivered(ana)
  const saved = sender.ImportReview({ importId }).pipe(
    Effect.orDie,
    Effect.map((read) => read.decisions)
  )
  const expectSaved = (rows: ReadonlyArray<string>) =>
    Effect.map(saved, (decisions) => expect(A.map(decisions, (row) => row.row)).toEqual(rows))
  return { world, sender, waits, opened, refused, delivered, editorAgain, saved, expectSaved }
})

/** Waits for the notices above the review to read as asked. */
const notices = ({
  registry,
  until
}: Page & {
  readonly until: (said: ReturnType<typeof saidBy>) => boolean
}) =>
  AtomRegistry.toStream(registry, liveReviewRefusalsOf(importId)).pipe(
    Stream.filter(() => until(saidBy(registry))),
    Stream.take(1),
    Stream.runDrain
  )
const saidBy = (registry: AtomRegistry.AtomRegistry) => registry.get(liveReviewRefusalsOf(importId))

/** Presses "Save again" on the notice that names this decision. */
const saveAgain = ({ registry, label }: Page & { readonly label: string }) =>
  A.forEach(
    A.filter(saidBy(registry), ({ sentence }) => Str.includes(label)(sentence)),
    ({ commandId }) => registry.set(resendLiveReviewRefusalOf(importId), commandId)
  )

/** What "Use mine" is offered on: each group of lines with its button for all, and each line's words. */
const offered = (registry: AtomRegistry.AtomRegistry) =>
  lineGroups({ lines: registry.get(liveReviewLinesOf(importId)), canDecide: true, words: englishWords })

/** Presses the button of this name on every line. */
const pressOnLines = ({ registry, label }: Page & { readonly label: string }) => {
  const lines = A.flatMap(offered(registry), (group) => group.lines)
  const picks = A.flatMap(lines, (line) =>
    A.map(
      A.filter(line.actions, (action) => action.label === label),
      (action) => LinePick.make({ rowId: line.rowId, keep: action.keep })
    )
  )
  registry.set(settleLiveReviewOf(importId), picks)
}

it.effect(
  "after the role is given back and the page read again, nothing says to ask for it, nothing is sent, and Save again saves",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* scene
    // The page still takes her for an editor when the server refuses both decisions, so it asks who she is.
    const lowered = yield* page.opened({
      who: ana,
      client: { ...page.sender, DecideRow: denied, DecideGroup: denied }
    })
    const refreshed = vi.spyOn(lowered, "refresh")
    lowered.set(liveReviewPressOf(importId), leaveOutRow)
    lowered.set(liveReviewPressOf(importId), leaveOutTwo)
    yield* page.waits({ registry: lowered, count: 2 })
    yield* onceActsAnswered({ registry: lowered, id: importId })
    expect(refreshed).toHaveBeenCalledWith(lowered.get(memberSource))

    // Opened again as a viewer, the refusals stand and name the role.
    const viewer = yield* page.opened({
      who: Member.make(Struct.assign(ana, { role: "viewer" as const })),
      client: page.sender
    })
    yield* page.waits({ registry: viewer, count: 2 })
    expect(saidBy(viewer)).toMatchObject([
      {
        sentence:
          "Not saved: Leave out 2. You are a viewer in Prairie. This needs the editor role: ask an admin there.",
        canSave: false
      }
    ])

    // And as an editor again.
    const editor = yield* page.editorAgain
    yield* page.waits({ registry: editor, count: 2 })
    yield* notices({ registry: editor, until: A.some(({ canSave }) => canSave) })
    expect(saidBy(editor)).toMatchObject([
      { sentence: "Not saved: Leave out 2. Your role allows this now. Save it again, or dismiss it.", canSave: true }
    ])
    const lines = R.values(editor.get(liveReviewLinesOf(importId)))
    expect(A.flatMap(lines, (line) => A.map(line.sides, (side) => side.refused))).toEqual([O.none()])
    const said = A.flatMap(offered(editor), (asked) => asked.lines)
    expect(A.map(said, (line) => [line.text, A.map(line.actions, (action) => action.label)])).toEqual([
      ["Row 2: saved now: no decision. Yours: left out.", ["Use mine", "Keep what is saved"]]
    ])
    yield* page.expectSaved([])

    const before = saidBy(editor)
    saveAgain({ registry: editor, label: "Leave out 2" })
    yield* page.waits({ registry: editor, count: 1 })
    yield* page.expectSaved(["row-3", "row-4"])
    // Nothing is left to dismiss: a second press on the old message changes nothing.
    A.forEach(before, ({ commandId }) => editor.set(dismissLiveReviewRefusalOf(importId), commandId))
    expect(editor.get(liveReviewWaitingOf(importId))).toBe(1)
  })
)

it.effect(
  "a group decision is saved after her own save on a row outside it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* scene
    yield* page.refused([leaveOutRow, leaveOutTwo])
    const editor = yield* page.editorAgain
    yield* page.waits({ registry: editor, count: 2 })

    pressOnLines({ registry: editor, label: "Use mine" })
    yield* page.waits({ registry: editor, count: 1 })
    yield* onceActsAnswered({ registry: editor, id: importId })
    saveAgain({ registry: editor, label: "Leave out 2" })
    yield* page.waits({ registry: editor, count: 0 })
    yield* page.expectSaved(["row-2", "row-3", "row-4"])
  })
)

it.effect(
  "two refused group decisions are both saved, one after the other",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* scene
    yield* page.refused([leaveOutTwo, leaveOutTwoMore])
    const editor = yield* page.editorAgain
    yield* page.waits({ registry: editor, count: 2 })

    saveAgain({ registry: editor, label: "Leave out 2." })
    yield* page.waits({ registry: editor, count: 1 })
    yield* onceActsAnswered({ registry: editor, id: importId })
    saveAgain({ registry: editor, label: "Leave out 2 more" })
    yield* page.waits({ registry: editor, count: 0 })
    yield* page.expectSaved(["row-3", "row-4", "row-5", "row-6"])
  })
)

it.effect(
  "a group decision stays unsaved, and holds Import, once a colleague changed one of its rows",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* scene
    yield* page.refused([leaveOutTwo])
    const colleague = yield* page.delivered(ben)
    colleague.set(liveReviewPressOf(importId), leaveOut(3))
    yield* page.waits({ registry: colleague, count: 0 })
    yield* onceActsAnswered({ registry: colleague, id: importId })

    const editor = yield* page.editorAgain
    yield* page.waits({ registry: editor, count: 1 })
    saveAgain({ registry: editor, label: "Leave out 2" })
    yield* notices({ registry: editor, until: A.every(({ canSave }) => !canSave) })
    yield* onceActsAnswered({ registry: editor, id: importId })
    expect(saidBy(editor)).toMatchObject([
      {
        sentence:
          "Not saved: Leave out 2. Row 3 changed since you decided. Look at it, decide again if you still want to, then dismiss this.",
        canSave: false
      }
    ])
    expect(editor.get(liveReviewWaitingOf(importId))).toBe(1)
    yield* page.expectSaved(["row-3"])

    A.forEach(saidBy(editor), ({ commandId }) => editor.set(dismissLiveReviewRefusalOf(importId), commandId))
    yield* page.waits({ registry: editor, count: 0 })
  })
)

const acceptSku = Act.cases.Row.make({
  type: "Row",
  step: "accept-sku",
  row: "row-2",
  label: "Accept SKU",
  decision: ReviewDecision.make({ accepted: ["sku"] })
})
const nameToo = Act.cases.Row.make({
  type: "Row",
  step: "type-name",
  row: "row-2",
  label: "Type a name",
  decision: ReviewDecision.make({ accepted: ["sku"], edits: { name: "Oak Foam Insert" } })
})

it.effect(
  "two refused decisions of one row are one line, and Use mine saves the newest, which holds both choices",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* scene
    yield* page.refused([acceptSku, nameToo, leaveOut(3)])
    const editor = yield* page.editorAgain
    yield* page.waits({ registry: editor, count: 3 })
    expect(
      A.map(
        A.flatMap(offered(editor), (group) => group.all),
        (all) => all.label
      )
    ).toEqual(["Use mine for all 2", "Keep what is saved for all 2"])

    pressOnLines({ registry: editor, label: "Use mine" })
    yield* page.waits({ registry: editor, count: 0 })
    const saved = yield* page.saved
    expect(A.map(saved, (row) => row.row)).toEqual(["row-2", "row-3"])
    expect(saved[0]?.decision).toMatchObject({ accepted: ["sku"], edits: { name: "Oak Foam Insert" } })
  })
)

it.effect(
  "two decisions of one row held for a colleague's are one line, and Use mine saves the newest",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* scene
    const editor = yield* page.editorAgain
    // A colleague's decision that her page has not received yet.
    const colleague = yield* page.world.memberAs(ben)
    yield* colleague
      .DecideRow({
        importId,
        row: RowId.make("row-2"),
        step: "leave-out-2",
        opening: 0,
        sawGroup: 0,
        covered: false,
        asItReads: false,
        saw: 0,
        sawUndone: 0,
        flags: '{"out":true}',
        madeOn: 0,
        label: "Leave out row 2",
        redoes: O.none(),
        notice: ""
      })
      .pipe(Effect.orDie)
    editor.set(liveReviewPressOf(importId), acceptSku)
    editor.set(liveReviewPressOf(importId), nameToo)
    yield* AtomRegistry.toStream(editor, liveReviewLinesOf(importId)).pipe(
      Stream.filter((lines) => R.has(lines, "row-2")),
      Stream.take(1),
      Stream.runDrain
    )
    yield* onceActsAnswered({ registry: editor, id: importId })
    expect(editor.get(liveReviewWaitingOf(importId))).toBe(2)
    yield* page.world.drain
    editor.refresh(importReviewOf(importId))
    const read = AtomRegistry.getResult(editor, importReviewOf(importId), { suspendOnWaiting: true })
    const fresh = yield* read.pipe(Effect.orDie)
    expect(fresh.decisions).toMatchObject([{ row: "row-2", by: ben.id }])
    expect(A.map(R.values(editor.get(liveReviewLinesOf(importId))), (line) => line.sides.length)).toEqual([1])

    pressOnLines({ registry: editor, label: "Use mine" })
    yield* page.waits({ registry: editor, count: 0 })
    const saved = yield* page.saved
    expect(saved[0]?.decision).toMatchObject({ accepted: ["sku"], edits: { name: "Oak Foam Insert" } })
  })
)

it.effect(
  "an undo held behind a colleague's later group can be dismissed, and Import is no longer held",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* scene
    const editor = yield* page.opened({
      who: ana,
      client: {
        ...page.sender,
        DecideRow: (...args: Parameters<typeof page.sender.DecideRow>) =>
          Effect.tap(page.sender.DecideRow(...args), () => page.world.drain),
        UndoRowStep: () => Effect.fail(GroupedAfter.make({ last: 9 }))
      }
    })
    editor.set(liveReviewPressOf(importId), leaveOutRow)
    yield* page.waits({ registry: editor, count: 0 })
    yield* onceActsAnswered({ registry: editor, id: importId })

    const { stacks, onPress } = liveReviewHistoryOf(importId)
    const history = yield* AtomRegistry.toStream(editor, stacks).pipe(
      Stream.filter(({ undo }) => A.isReadonlyArrayNonEmpty(undo)),
      Stream.runHead,
      Effect.flatMap(Effect.fromOption),
      Effect.orDie
    )
    const step = yield* Effect.fromOption(A.head(history.undo)).pipe(Effect.orDie)
    editor.set(onPress, { direction: "Undo", step })
    yield* notices({ registry: editor, until: A.isReadonlyArrayNonEmpty })
    yield* onceActsAnswered({ registry: editor, id: importId })
    expect(editor.get(liveReviewWaitingOf(importId))).toBe(1)

    A.forEach(saidBy(editor), ({ commandId }) => editor.set(dismissLiveReviewRefusalOf(importId), commandId))
    yield* page.waits({ registry: editor, count: 0 })
    expect(saidBy(editor)).toEqual([])
    yield* page.expectSaved(["row-2"])
  })
)
