/**
 * A decision refused for the role stays unsaved after the role is given back: the old refusal is not said any more,
 * nothing is sent by itself, and the person saves it or lets it go.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as RpcClientError from "effect/rpc/RpcClientError"
import * as TestClock from "effect/testing/TestClock"

import { vi } from "vitest"

import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import { ColumnAt, ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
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
  columns: [
    { index: 0, letter: "A", label: "SKU" },
    { index: 1, letter: "B", label: "Code" }
  ],
  rows: A.map([2, 3, 4, 5, 6], (rowNumber) => ({
    rowNumber,
    cells: A.map(["HB", "ZZ"], (text) => StagedCell.make({ text: `${text}-${rowNumber}`, shown: O.none() }))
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
  /** Makes each press on the review as the one before left it, still unsaved. */
  const pressEach = Effect.fnUntraced(function* ({
    registry,
    presses
  }: Page & { readonly presses: ReadonlyArray<Act> }): Effect.fn.Return<void> {
    const before = registry.get(liveReviewWaitingOf(importId))
    yield* Effect.forEach(
      presses,
      (press, index) => {
        registry.set(liveReviewPressOf(importId), press)
        return waits({ registry, count: before + index + 1 })
      },
      { concurrency: 1, discard: true }
    )
  })
  /** A page that makes these presses before the server answers, which then refuses each for the role. */
  const refused = Effect.fnUntraced(function* (
    presses: ReadonlyArray<Act>
  ): Effect.fn.Return<AtomRegistry.AtomRegistry, never, Scope.Scope> {
    const answers = yield* Deferred.make<void>()
    const deniedThen = () => Effect.andThen(Deferred.await(answers), denied())
    const registry = yield* opened({ who: ana, client: { ...sender, DecideRow: deniedThen, DecideGroup: deniedThen } })
    yield* pressEach({ registry, presses })
    yield* Deferred.succeed(answers, undefined)
    yield* onceActsAnswered({ registry, id: importId })
    return registry
  })
  /** A page that makes each press only after the server refused the one before it for the role. */
  const refusedInTurn = Effect.fnUntraced(function* (
    presses: ReadonlyArray<Act>
  ): Effect.fn.Return<AtomRegistry.AtomRegistry, never, Scope.Scope> {
    const registry = yield* opened({ who: ana, client: { ...sender, DecideRow: denied, DecideGroup: denied } })
    yield* Effect.forEach(
      presses,
      (press) =>
        Effect.andThen(pressEach({ registry, presses: [press] }), onceActsAnswered({ registry, id: importId })),
      { concurrency: 1, discard: true }
    )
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
  /** A colleague's decision of row 2 that no page has received yet: the change it was recorded as. */
  const colleagueDecides = Effect.fnUntraced(function* ({
    saw,
    flags
  }: {
    readonly saw: number
    readonly flags: string
  }): Effect.fn.Return<number, never, Scope.Scope> {
    const colleague = yield* world.memberAs(ben)
    const { reply } = yield* colleague
      .DecideRow({
        importId,
        row: RowId.make("row-2"),
        step: `colleague-after-${saw}`,
        opening: 0,
        sawGroup: 0,
        covered: false,
        asItReads: false,
        saw,
        sawUndone: 0,
        flags,
        madeOn: 0,
        label: "Decide row 2",
        redoes: O.none(),
        notice: ""
      })
      .pipe(Effect.orDie)
    return reply.change
  })
  /** A colleague matches SKU to this column of the file. */
  const colleagueMatches = Effect.fnUntraced(function* ({
    column,
    saw
  }: {
    readonly column: number
    readonly saw: number
  }): Effect.fn.Return<void, never, Scope.Scope> {
    const colleague = yield* world.memberAs(ben)
    const columns = yield* ColumnsText.encodeEffect({
      ...fieldColumnsOf([]),
      sku: ColumnAt.make({ index: column })
    }).pipe(Effect.orDie)
    yield* colleague.MatchColumn({ importId, columns, saw, opening: 0, step: O.none() }).pipe(Effect.orDie)
  })
  /** Her page opened again as an editor. */
  const editorAgain = delivered(ana)
  const saved = sender.ImportReview({ importId }).pipe(
    Effect.orDie,
    Effect.map((read) => read.decisions)
  )
  const expectSaved = (rows: ReadonlyArray<string>) =>
    Effect.map(saved, (decisions) => expect(A.map(decisions, (row) => row.row)).toEqual(rows))
  return {
    world,
    sender,
    waits,
    opened,
    pressEach,
    refused,
    refusedInTurn,
    delivered,
    colleagueDecides,
    colleagueMatches,
    editorAgain,
    saved,
    expectSaved
  }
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
    yield* notices({ registry: editor, until: A.some(({ canSave }) => canSave) })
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
    yield* notices({ registry: editor, until: A.some(({ canSave }) => canSave) })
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
    yield* notices({ registry: editor, until: A.some(({ sentence }) => Str.includes("Row 3 changed")(sentence)) })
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
    const answers = yield* Deferred.make<void>()
    const editor = yield* page.opened({
      who: ana,
      client: {
        ...page.sender,
        DecideRow: (...args: Parameters<typeof page.sender.DecideRow>) =>
          Deferred.await(answers).pipe(
            Effect.andThen(page.sender.DecideRow(...args)),
            Effect.tap(() => page.world.drain)
          )
      }
    })
    // A colleague's decision that her page has not received yet.
    yield* page.colleagueDecides({ saw: 0, flags: '{"out":true}' })
    yield* page.pressEach({ registry: editor, presses: [acceptSku, nameToo] })
    yield* Deferred.succeed(answers, undefined)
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

const nameOnly = Act.cases.Row.make({
  type: "Row",
  step: "type-name-only",
  row: "row-2",
  label: "Type a name",
  decision: ReviewDecision.make({ edits: { name: "Oak Foam Insert" } })
})
const nameLast = Act.cases.Row.make(Struct.assign(nameOnly, { step: "type-name-last" }))

/** Each line's words above the review. */
const linesSaid = (registry: AtomRegistry.AtomRegistry) =>
  A.flatMap(offered(registry), (group) => A.map(group.lines, (line) => line.text))

/** What is left once the person pressed this button on the lines and every act was answered. */
const afterPress = Effect.fnUntraced(function* ({
  registry,
  label
}: Page & { readonly label: string }): Effect.fn.Return<{
  readonly unsaved: number
  readonly lines: ReadonlyArray<string>
}> {
  const before = registry.get(liveReviewWaitingOf(importId))
  pressOnLines({ registry, label })
  yield* AtomRegistry.toStream(registry, liveReviewWaitingOf(importId)).pipe(
    Stream.filter((waiting) => waiting < before),
    Stream.take(1),
    Stream.runDrain
  )
  yield* onceActsAnswered({ registry, id: importId })
  return { unsaved: registry.get(liveReviewWaitingOf(importId)), lines: linesSaid(registry) }
})

const typedName = "typed Name: Oak Foam Insert."

it.effect.each([
  { first: acceptSku, was: "accepted the proposal for SKU.", label: "Use mine", now: typedName },
  { first: acceptSku, was: "accepted the proposal for SKU.", label: "Keep what is saved", now: "no decision." },
  { first: leaveOutRow, was: "left out.", label: "Use mine", now: typedName },
  { first: leaveOutRow, was: "left out.", label: "Keep what is saved", now: "no decision." }
])(
  "a decision made after its row's older one was refused does not hide it: $label leaves the older with its own line ($was)",
  Effect.fnUntraced(function* ({ first, was, label, now }): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* scene
    yield* page.refusedInTurn([first, nameOnly])
    const editor = yield* page.editorAgain
    yield* page.waits({ registry: editor, count: 2 })
    expect(linesSaid(editor)).toEqual([`Row 2: saved now: no decision. Yours: ${typedName}`])

    // The older one was not shown, so it is still unsaved, holds Import and now has the line.
    const newerGone = yield* afterPress({ registry: editor, label })
    expect(newerGone).toEqual({
      unsaved: 1,
      lines: [`Row 2: saved now: ${now} Yours: ${was}`]
    })
    const bothGone = yield* afterPress({ registry: editor, label: "Use mine" })
    expect(bothGone).toEqual({ unsaved: 0, lines: [] })
    const saved = yield* page.saved
    expect(saved).toHaveLength(1)
    expect(saved[0]?.decision).toMatchObject({
      place: first.decision.place,
      accepted: first.decision.accepted,
      edits: {}
    })
  })
)

it.effect(
  "a decision made over one still on its way holds that one only, not the one refused before them",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* scene
    const answers = yield* Deferred.make<void>()
    const lowered = yield* page.opened({
      who: ana,
      client: {
        ...page.sender,
        DecideRow: (...[command]: Parameters<typeof page.sender.DecideRow>) =>
          command.step === leaveOutRow.step ? denied() : Effect.andThen(Deferred.await(answers), denied())
      }
    })
    yield* page.pressEach({ registry: lowered, presses: [leaveOutRow] })
    yield* onceActsAnswered({ registry: lowered, id: importId })
    yield* page.pressEach({ registry: lowered, presses: [acceptSku, nameToo] })
    yield* Deferred.succeed(answers, undefined)
    yield* onceActsAnswered({ registry: lowered, id: importId })

    const editor = yield* page.editorAgain
    yield* page.waits({ registry: editor, count: 3 })
    const left = yield* afterPress({ registry: editor, label: "Keep what is saved" })
    expect(left).toEqual({
      unsaved: 1,
      lines: ["Row 2: saved now: no decision. Yours: left out."]
    })
  })
)

it.effect.each([
  { label: "Use mine", older: `Row 2: saved now: ${typedName} Yours: left out.` },
  {
    label: "Keep theirs",
    older: "Row 2: decided since by someone else or another tab: no decision. Yours: left out."
  }
])(
  "two decisions held for a colleague's in turn are each shown: $label settles the newer alone",
  Effect.fnUntraced(function* ({ label, older }): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* scene
    // Her page receives a colleague's decision only when it reads again.
    const editor = yield* page.opened({
      who: ana,
      client: {
        ...page.sender,
        DecideRow: (...args: Parameters<typeof page.sender.DecideRow>) =>
          Effect.tap(page.sender.DecideRow(...args), () => page.world.drain)
      }
    })
    const readAgain = Effect.gen(function* () {
      yield* page.world.drain
      editor.refresh(importReviewOf(importId))
      yield* AtomRegistry.getResult(editor, importReviewOf(importId), { suspendOnWaiting: true }).pipe(Effect.orDie)
      yield* onceActsAnswered({ registry: editor, id: importId })
    })
    const change = yield* page.colleagueDecides({ saw: 0, flags: '{"accepted":["sku"]}' })
    yield* page.pressEach({ registry: editor, presses: [leaveOutRow] })
    yield* readAgain
    yield* page.colleagueDecides({ saw: change, flags: "{}" })
    yield* page.pressEach({ registry: editor, presses: [nameLast] })
    yield* readAgain
    expect(editor.get(liveReviewWaitingOf(importId))).toBe(2)
    const shown = linesSaid(editor)
    expect(shown).toHaveLength(1)
    expect(shown[0]).toContain(`Yours: ${typedName}`)

    const left = yield* afterPress({ registry: editor, label })
    expect(left).toEqual({ unsaved: 1, lines: [older] })
  })
)

it.effect(
  "a group decision the server refuses a second time stays unsaved, can be saved again and holds Import",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* scene
    yield* page.refused([leaveOutTwo])
    const asked = yield* Deferred.make<void>()
    const editor = yield* page.opened({
      who: ana,
      client: { ...page.sender, DecideGroup: () => Effect.andThen(Deferred.succeed(asked, undefined), denied()) }
    })
    yield* page.waits({ registry: editor, count: 1 })
    yield* notices({ registry: editor, until: A.some(({ canSave }) => canSave) })
    saveAgain({ registry: editor, label: "Leave out 2" })
    yield* Deferred.await(asked)
    yield* onceActsAnswered({ registry: editor, id: importId })
    expect(editor.get(liveReviewWaitingOf(importId))).toBe(1)

    const again = yield* page.editorAgain
    yield* page.waits({ registry: again, count: 1 })
    yield* notices({ registry: again, until: A.some(({ canSave }) => canSave) })
    expect(saidBy(again)).toMatchObject([
      { sentence: "Not saved: Leave out 2. Your role allows this now. Save it again, or dismiss it.", canSave: true }
    ])
    saveAgain({ registry: again, label: "Leave out 2" })
    yield* page.waits({ registry: again, count: 0 })
    yield* page.expectSaved(["row-3", "row-4"])
  })
)

const lostConnection = RpcClientError.RpcClientError.make({
  reason: RpcClientError.RpcClientDefect.make({ message: "the socket closed", cause: "the socket closed" })
})
const checks: ReadonlyArray<{
  readonly check: string
  readonly answer: Effect.Effect<never, RpcClientError.RpcClientError>
  readonly sentence: string
}> = [
  {
    check: "is still running",
    answer: Effect.never,
    sentence:
      "Not saved: Leave out 2. Your role allows this now. Checking whether the review changed since you decided."
  },
  {
    check: "could not be read",
    answer: Effect.fail(lostConnection),
    sentence:
      "Not saved: Leave out 2. Your role allows this now, but we could not check whether the review changed since you decided. Reload the page to check again, or dismiss this."
  }
]

it.effect.each(checks)(
  "a group decision offers no Save again while the check for what moved $check",
  Effect.fnUntraced(function* ({ answer, sentence }): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* scene
    yield* page.refused([leaveOutRow, leaveOutTwo])
    // Her own save on another row, so what the import recorded since has to be read.
    const other = yield* page.editorAgain
    yield* page.waits({ registry: other, count: 2 })
    pressOnLines({ registry: other, label: "Use mine" })
    yield* page.waits({ registry: other, count: 1 })
    yield* onceActsAnswered({ registry: other, id: importId })

    const editor = yield* page.opened({
      who: ana,
      client: { ...page.sender, ImportActs: { ...page.sender.ImportActs, list: () => answer } }
    })
    yield* page.waits({ registry: editor, count: 1 })
    yield* notices({ registry: editor, until: A.some((said) => said.sentence === sentence) }).pipe(
      Effect.timeoutOption("2 seconds"),
      TestClock.withLive
    )
    expect(saidBy(editor)).toMatchObject([{ sentence, canSave: false }])
    yield* page.expectSaved(["row-2"])
  })
)

it.effect(
  "Save again comes back by itself once the connection does, after a check that could not be read",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* scene
    yield* page.refused([leaveOutRow, leaveOutTwo])
    const other = yield* page.editorAgain
    yield* page.waits({ registry: other, count: 2 })
    pressOnLines({ registry: other, label: "Use mine" })
    yield* page.waits({ registry: other, count: 1 })
    yield* onceActsAnswered({ registry: other, id: importId })

    const down = MutableRef.make(true)
    const { ImportActs } = page.sender
    const list = (...args: Parameters<typeof ImportActs.list>) =>
      Effect.suspend(() => (down.current ? Effect.fail(lostConnection) : ImportActs.list(...args)))
    const editor = yield* page.opened({ who: ana, client: { ...page.sender, ImportActs: { ...ImportActs, list } } })
    yield* page.waits({ registry: editor, count: 1 })
    yield* notices({ registry: editor, until: A.some(({ sentence }) => Str.includes("could not check")(sentence)) })

    MutableRef.set(down, false)
    window.dispatchEvent(new Event("online"))
    yield* notices({ registry: editor, until: A.some(({ canSave }) => canSave) }).pipe(
      Effect.timeoutOption("2 seconds"),
      TestClock.withLive
    )
    expect(saidBy(editor)).toMatchObject([
      { sentence: "Not saved: Leave out 2. Your role allows this now. Save it again, or dismiss it.", canSave: true }
    ])
  })
)

it.effect(
  "Save again stays while the review is read again and nothing in it changed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* scene
    yield* page.refused([leaveOutRow, leaveOutTwo])
    const other = yield* page.editorAgain
    yield* page.waits({ registry: other, count: 2 })
    pressOnLines({ registry: other, label: "Use mine" })
    yield* page.waits({ registry: other, count: 1 })
    yield* onceActsAnswered({ registry: other, id: importId })

    const held = MutableRef.make(false)
    const { ImportActs } = page.sender
    const list = (...args: Parameters<typeof ImportActs.list>) =>
      Effect.suspend(() => (held.current ? Effect.never : ImportActs.list(...args)))
    const editor = yield* page.opened({ who: ana, client: { ...page.sender, ImportActs: { ...ImportActs, list } } })
    yield* page.waits({ registry: editor, count: 1 })
    yield* notices({ registry: editor, until: A.some(({ canSave }) => canSave) })

    // A second check would never answer, and Save again would be gone.
    MutableRef.set(held, true)
    editor.refresh(importReviewOf(importId))
    expect(editor.get(importReviewOf(importId)).waiting).toBe(true)
    expect(saidBy(editor)).toMatchObject([{ canSave: true }])
    yield* AtomRegistry.getResult(editor, importReviewOf(importId), { suspendOnWaiting: true }).pipe(Effect.orDie)
    expect(saidBy(editor)).toMatchObject([{ canSave: true }])
  })
)

it.effect(
  "a group decision names no Save again while another decision is on its way",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* scene
    yield* page.refused([leaveOutTwo])
    const editor = yield* page.opened({ who: ana, client: { ...page.sender, DecideRow: () => Effect.never } })
    yield* page.waits({ registry: editor, count: 1 })
    yield* notices({ registry: editor, until: A.some(({ canSave }) => canSave) })
    yield* page.pressEach({ registry: editor, presses: [leaveOutRow] })
    yield* notices({ registry: editor, until: A.every(({ canSave }) => !canSave) })
    expect(saidBy(editor)).toMatchObject([
      {
        sentence:
          "Not saved: Leave out 2. Your role allows this now. Your other decision is still being sent. Wait for it, or dismiss this one.",
        canSave: false
      }
    ])
  })
)

it.effect(
  "a group decision is not sent once a colleague decided a row outside it, and says the review changed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* scene
    yield* page.refused([leaveOutTwo])
    const colleague = yield* page.delivered(ben)
    colleague.set(liveReviewPressOf(importId), leaveOutRow)
    yield* page.waits({ registry: colleague, count: 0 })
    yield* onceActsAnswered({ registry: colleague, id: importId })

    const editor = yield* page.editorAgain
    yield* page.waits({ registry: editor, count: 1 })
    saveAgain({ registry: editor, label: "Leave out 2" })
    yield* notices({ registry: editor, until: A.every(({ sentence }) => !Str.includes("Your role allows")(sentence)) })
    yield* onceActsAnswered({ registry: editor, id: importId })
    expect(saidBy(editor)).toMatchObject([
      {
        sentence:
          "Not saved: Leave out 2. The review changed since you decided. Look at its rows, decide again if you still want to, then dismiss this.",
        canSave: false
      }
    ])
    expect(editor.get(liveReviewWaitingOf(importId))).toBe(1)
    yield* page.expectSaved(["row-2"])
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

const matchedAgain = "A column was matched again since you last saw it. Check the updated review before deciding."

it.effect.each([
  {
    press: acceptSku,
    line: `Row 2: you accepted the proposal for SKU. Not saved: ${matchedAgain}`,
    label: "Dismiss",
    kept: []
  },
  {
    press: nameToo,
    line: `Row 2: saved now: no decision. Yours: ${typedName} ${matchedAgain}`,
    label: "Use mine",
    kept: [{ accepted: [], edits: { name: "Oak Foam Insert" } }]
  }
])(
  "a decision refused for the role is not saved for a column matched again since: $line",
  Effect.fnUntraced(function* ({ press, line, label, kept }): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* scene
    yield* page.colleagueMatches({ column: 0, saw: 0 })
    yield* page.world.drain
    yield* page.refused([press])
    yield* page.colleagueMatches({ column: 1, saw: 1 })
    yield* page.world.drain

    const editor = yield* page.editorAgain
    yield* page.waits({ registry: editor, count: 1 })
    expect(linesSaid(editor)).toEqual([line])
    yield* afterPress({ registry: editor, label })
    expect(editor.get(liveReviewWaitingOf(importId))).toBe(0)
    const saved = yield* page.saved
    expect(A.map(saved, ({ decision }) => decision)).toMatchObject(kept)
  })
)

it.effect(
  "a decision whose Use mine met a column matched again is not saved by a second Use mine",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* scene
    yield* page.colleagueMatches({ column: 0, saw: 0 })
    yield* page.world.drain
    yield* page.refused([acceptSku])
    const met = yield* Deferred.make<void>()
    const editor = yield* page.opened({
      who: ana,
      client: {
        ...page.sender,
        DecideRow: Effect.fnUntraced(
          function* (
            ...args: Parameters<typeof page.sender.DecideRow>
          ): Effect.fn.Return<
            Effect.Success<ReturnType<typeof page.sender.DecideRow>>,
            Effect.Error<ReturnType<typeof page.sender.DecideRow>>
          > {
            // The colleague matches the column between her press and the server's answer to it.
            if (!(yield* Deferred.isDone(met))) {
              yield* page.colleagueMatches({ column: 1, saw: 1 }).pipe(Effect.scoped)
              yield* page.world.drain
              yield* Deferred.succeed(met, undefined)
            }
            return yield* page.sender.DecideRow(...args)
          },
          Effect.tap(() => page.world.drain)
        )
      }
    })
    yield* page.waits({ registry: editor, count: 1 })
    pressOnLines({ registry: editor, label: "Use mine" })
    yield* Deferred.await(met)
    yield* onceActsAnswered({ registry: editor, id: importId })
    yield* AtomRegistry.getResult(editor, importReviewOf(importId), { suspendOnWaiting: true }).pipe(Effect.orDie)
    expect(editor.get(liveReviewWaitingOf(importId))).toBe(1)

    const said = linesSaid(editor)
    pressOnLines({ registry: editor, label: "Use mine" })
    yield* onceActsAnswered({ registry: editor, id: importId })
    yield* page.expectSaved([])
    expect(said).toEqual([`Row 2: you accepted the proposal for SKU. Not saved: ${matchedAgain}`])
  })
)

it.effect(
  "a refused decision made again and saved goes, with the older one it was made over",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* scene
    yield* page.refused([acceptSku, nameToo])
    const editor = yield* page.editorAgain
    yield* page.waits({ registry: editor, count: 2 })
    editor.set(liveReviewPressOf(importId), Act.cases.Row.make(Struct.assign(nameToo, { step: "type-name-again" })))
    yield* AtomRegistry.toStream(editor, liveReviewWaitingOf(importId)).pipe(
      Stream.filter((waiting) => waiting === 3),
      Stream.take(1),
      Stream.runDrain
    )
    yield* onceActsAnswered({ registry: editor, id: importId })
    yield* page.expectSaved(["row-2"])
    expect({ unsaved: editor.get(liveReviewWaitingOf(importId)), lines: linesSaid(editor) }).toEqual({
      unsaved: 0,
      lines: []
    })
  })
)
