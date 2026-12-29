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
import * as Struct from "effect/Struct"
import type * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { vi } from "vitest"

import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import { lineGroups } from "@inventory/catalog-web/Draft/LeftOver.rules"
import { importReviewOf } from "@inventory/catalog-web/Import/Imports.atoms"
import {
  dismissLiveReviewRefusalOf,
  followLiveReviewOf,
  liveReviewLinesOf,
  liveReviewPressOf,
  liveReviewRefusalsOf,
  liveReviewWaitingOf,
  resendLiveReviewRefusalOf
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
const table = StagedTable.make({
  fileName: "items.csv",
  kind: "Csv",
  sheet: O.none(),
  headerRowNumber: 1,
  columns: [{ index: 0, letter: "A", label: "SKU" }],
  rows: A.map([2, 3, 4], (rowNumber) => ({
    rowNumber,
    cells: [StagedCell.make({ text: `HB-${rowNumber}`, shown: O.none() })]
  })),
  notes: []
})
const leftOut = ReviewDecision.make({ place: { kind: "LeftOut", wasKept: false } })
const leaveOutRow = Act.cases.Row.make({
  type: "Row",
  step: "leave-out-2",
  row: "row-2",
  label: "Leave out row 2",
  decision: leftOut
})
const leaveOutTwo = Act.cases.Group.make({
  type: "Group",
  step: "leave-out-3-and-4",
  parts: [ActPart.make({ patch: { kind: "LeaveOut" }, rows: ["row-3", "row-4"] })],
  count: 2,
  label: "Leave out 2",
  notice: O.none()
})

interface Page {
  readonly registry: AtomRegistry.AtomRegistry
}

/** Keeps an atom read for the test. */
const watched = <A>({ registry, atom }: Page & { readonly atom: Atom.Atom<A> }) =>
  Effect.acquireRelease(
    Effect.sync(() => registry.mount(atom)),
    (release) => Effect.sync(release)
  )

it.effect(
  "after the role is given back and the page read again, nothing says to ask for it, nothing is sent, and Save again saves",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    yield* installTabStorage()
    const world = yield* modelWorld({ importId, table, owner: ana, members: [ana] })
    const sender = yield* world.memberAs(ana)
    const denied = () => Effect.fail(NotPermitted.make({ required: "editor" }))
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
      return registry
    })

    // The page still takes her for an editor when the server refuses both decisions, so it asks who she is.
    const lowered = yield* opened({ who: ana, client: { ...sender, DecideRow: denied, DecideGroup: denied } })
    const refreshed = vi.spyOn(lowered, "refresh")
    lowered.set(liveReviewPressOf(importId), leaveOutRow)
    lowered.set(liveReviewPressOf(importId), leaveOutTwo)
    yield* AtomRegistry.toStream(lowered, liveReviewRefusalsOf(importId)).pipe(
      Stream.filter(A.isReadonlyArrayNonEmpty),
      Stream.take(1),
      Stream.runDrain
    )
    yield* waits({ registry: lowered, count: 2 })
    expect(refreshed).toHaveBeenCalledWith(lowered.get(memberSource))

    // Opened again as a viewer, the refusals stand and name the role.
    const viewer = yield* opened({ who: Member.make(Struct.assign(ana, { role: "viewer" as const })), client: sender })
    yield* watched({ registry: viewer, atom: followLiveReviewOf(importId) })
    yield* waits({ registry: viewer, count: 2 })
    expect(viewer.get(liveReviewRefusalsOf(importId))).toMatchObject([
      {
        sentence:
          "Not saved: Leave out 2. You are a viewer in Prairie. This needs the editor role: ask an admin there.",
        canSave: false,
        dismiss: true
      }
    ])

    // And as an editor again.
    const sentRows: Array<string> = []
    const editor = yield* opened({
      who: ana,
      client: {
        ...sender,
        DecideRow: (...args: Parameters<typeof sender.DecideRow>) => {
          sentRows.push(args[0].row)
          return sender.DecideRow(...args)
        },
        DecideGroup: (...args: Parameters<typeof sender.DecideGroup>) => {
          sentRows.push(args[0].label)
          return Effect.tap(sender.DecideGroup(...args), () => world.drain)
        }
      }
    })
    yield* watched({ registry: editor, atom: followLiveReviewOf(importId) })
    yield* waits({ registry: editor, count: 2 })
    const [group] = editor.get(liveReviewRefusalsOf(importId))
    expect(group).toMatchObject({
      sentence: "Not saved: Leave out 2. Your role allows this now. Save it again, or dismiss it.",
      canSave: true,
      dismiss: true
    })
    const lines = editor.get(liveReviewLinesOf(importId))
    expect(A.flatMap(R.values(lines), (line) => A.map(line.sides, (side) => side.refused))).toEqual([O.none()])
    const said = A.flatMap(lineGroups({ lines, canDecide: true, words: englishWords }), (asked) => asked.lines)
    expect(A.map(said, (line) => [line.text, A.map(line.actions, (action) => action.label)])).toEqual([
      ["Row 2: saved now: no decision. Yours: left out.", ["Use mine", "Keep what is saved"]]
    ])
    expect(sentRows).toEqual([])

    const { commandId } = yield* Effect.fromOption(O.fromUndefinedOr(group)).pipe(Effect.orDie)
    editor.set(resendLiveReviewRefusalOf(importId), commandId)
    yield* waits({ registry: editor, count: 1 })
    expect(sentRows).toEqual(["Leave out 2"])
    const saved = yield* sender.ImportReview({ importId }).pipe(Effect.orDie)
    expect(A.map(saved.decisions, (row) => row.row)).toEqual(["row-3", "row-4"])
    // Nothing is left to dismiss: a second press on the old message changes nothing.
    editor.set(dismissLiveReviewRefusalOf(importId), commandId)
    expect(editor.get(liveReviewWaitingOf(importId))).toBe(1)
  })
)
