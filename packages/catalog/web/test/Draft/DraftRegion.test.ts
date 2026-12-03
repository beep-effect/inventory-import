/**
 * The review region's own state beside the draft, wired: the region holds its decisions with their undo history
 * (`reviewStateOf`), and the draft says when it must start again from what is shown now. What is held here is that the
 * region really does: after another person's row arrives, what the region reads is what the screen shows, said once
 * as a change from another screen, and not said for the person's own match; and a return inside the idle time, when
 * the view changed meanwhile, does not find the region as it was.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as HttpApiError from "effect/http-api/HttpApiError"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { vi } from "vitest"

import type { SaveRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { draftOf } from "@inventory/catalog-web/Draft/Draft.atoms"
import * as DraftState from "@inventory/catalog-web/Draft/Draft.state"
import { importViewOf, importViewShownOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import {
  draftEventsOf,
  followDraftOf,
  regionEpochOf,
  regionStateOf,
  reviewLocalOf,
  reviewStateOf,
  rowsNotSavedOf
} from "@inventory/catalog-web/Review/ReviewDraft.atoms"
import { libraryClockFaked, libraryTimePasses, settle, testTime } from "@inventory/client/TestWorld"
import { act } from "@inventory/review/Draft/Act.rules"
import { saved } from "@inventory/review/Draft/DraftStart.rules"
import type { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"

import { importNo, registryOnTime, registryStart, viewAt } from "../support/catalog.ts"

/** These rule-only cases declare no drawing columns; the same domain is reused between decisions. */
const reviewColumns: ReadonlyArray<ReviewColumn> = []

// What is said to the person.
const page = vi.hoisted(() => ({
  said: Array<string>(),
  descriptions: Array<O.Option<string>>(),
  actions: Array<() => void>()
}))
vi.mock("sonner", () => ({
  toast: Object.assign((title: string) => page.said.push(title), {
    dismiss: () => undefined,
    success: () => 0,
    loading: () => 0,
    error: (
      title: string,
      options?: { readonly description?: string; readonly action?: { readonly onClick: () => void } }
    ) => {
      page.said.push(title)
      page.descriptions.push(O.fromUndefinedOr(options?.description))
      O.map(O.fromUndefinedOr(options?.action), (action) => page.actions.push(action.onClick))
      return 0
    }
  })
}))

const out = decisionFromFlags({ out: true })
const rows = [ReviewRow.make({ id: "row-2", line: 2, cells: {} }), ReviewRow.make({ id: "row-5", line: 5, cells: {} })]

/**
 * One import with a server that takes every save and answers the next revision; the app's idle time is 120 ms here.
 * With `reads`, the server answers a read of the import with what it holds; otherwise a read never answers.
 */
type World = {
  readonly registry: AtomRegistry.AtomRegistry
  readonly atRevision: (parts: Partial<ImportView> & { readonly revision: number }) => ImportView
  readonly saves: ReadonlyArray<Omit<SaveRequest, "madeOn">>
  readonly open: () => () => void
  readonly leaveOut: (rowId: string) => void
  readonly region: () => readonly [ReadonlyArray<string>, number]
  readonly give: (view: ImportView) => void
  readonly happened: (event: DraftState.Message) => void
  readonly epoch: () => number
}
const worldOn = (options: {
  readonly id: ImportId
  readonly network: { readonly down: boolean }
  readonly reads: boolean
  readonly time: Layer.Layer<never>
}): Effect.Effect<World, never, Scope.Scope> => {
  const { id, network, reads, time } = options
  const saves: Array<Omit<SaveRequest, "madeOn">> = []
  const revision = { now: 10 }
  const stored: Record<string, SavedDecisions[string]> = {}
  const atRevision = (parts: Partial<ImportView> & { readonly revision: number }) => viewAt({ id, ...parts })
  return registryOnTime({
    ...registryStart,
    time,
    endpoints: {
      imports: {
        get: () =>
          reads ? Effect.sync(() => atRevision({ revision: revision.now, decisions: { ...stored } })) : Effect.never,
        decide: (request: { readonly payload: SaveRequest }) =>
          Effect.suspend(() => {
            const { madeOn: _madeOn, ...delta } = request.payload
            saves.push(delta)
            // The server's own failure, as the API says it: the request was fine, so it may pass when sent again.
            if (network.down) return Effect.fail(HttpApiError.InternalServerErrorProblem.make({}))
            revision.now += 1
            Object.assign(stored, delta.set)
            for (const rowId of delta.clear) delete stored[rowId]
            return Effect.succeed({ revision: revision.now, changed: true, notApplied: [], decidedSince: [] })
          })
      }
    },
    idleTTL: O.some(120)
  }).pipe(
    Effect.map((registry) => {
      registry.set(importViewOf(id), atRevision({ revision: 10 }))
      return {
        registry,
        atRevision,
        saves,
        /** The Review step is drawn: what it mounts, and the region of the epoch it is drawn at. */
        open: () => {
          const stops = [
            registry.mount(importViewShownOf(id)),
            registry.mount(reviewLocalOf(id)),
            registry.mount(followDraftOf(id)),
            registry.mount(regionStateOf(id)(registry.get(regionEpochOf(id))))
          ]
          return () => {
            for (const stop of stops) stop()
            registry.mount(importViewOf(id))
          }
        },
        /** The person leaves a row out, in the region. */
        leaveOut: (rowId: string) =>
          registry.set(
            reviewStateOf(id),
            act({
              columns: reviewColumns,
              rows,
              state: registry.get(reviewStateOf(id)),
              action: { type: "LeaveOut" as const, rowIds: [rowId] },
              recheck: O.none(),
              fixable: () => false,
              rejects: false
            }).state
          ),
        /** The rows the region holds a decision for, and how many steps its Undo can take back. */
        region: () => {
          const state = registry.get(reviewStateOf(id))
          return [R.keys(saved(state)), state.undo.length] as const
        },
        give: (view: ImportView) => registry.set(importViewOf(id), view),
        happened: (event: DraftState.Message) => registry.set(draftEventsOf(id), event),
        /** Which region the draft is at: one more each time the region must start again. */
        epoch: () => registry.get(regionEpochOf(id))
      }
    })
  )
}

const world = (options: Omit<Parameters<typeof worldOn>[0], "time">): Effect.Effect<World, never, Scope.Scope> =>
  Effect.flatMap(testTime, (time) => worldOn({ ...options, time }))

describe("the region beside the draft", () => {
  it.effect(
    "starts again from what is shown when another person's row arrives, and says so once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(41)
      const t = yield* world({ id, network: { down: false }, reads: false })
      t.open()
      yield* settle
      page.said.length = 0
      t.leaveOut("row-2")
      yield* settle
      expect([t.saves, t.region()]).toEqual([[{ over: {}, set: { "row-2": out }, clear: [] }], [["row-2"], 1]])
      // Somebody else left row 5 out.
      t.give(t.atRevision({ revision: 12, decisions: { "row-2": out, "row-5": out } }))
      yield* settle
      // The region reads both rows now, with a new history: its own state did not go on saying one.
      expect(t.region()).toEqual([["row-2", "row-5"], 0])
      expect(page.said).toEqual(["Updated with what changed on another screen"])

      // The person's own match brings a new view too: the region follows it, and nothing is said of another screen.
      t.happened(DraftState.Message.cases.MatchStarted.make({}))
      t.give(t.atRevision({ revision: 13, decisions: { "row-5": out } }))
      yield* settle
      t.happened(DraftState.Message.cases.MatchEnded.make({}))
      expect([t.region()[0], page.said.length]).toEqual([["row-5"], 1])
    })
  )

  it.effect(
    "is not found as it was on a return inside the idle time, when the view changed meanwhile",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      // The idle sweep reads Date.now and schedules a timer in effect/reactivity/AtomRegistry.ts:681 and :688.
      yield* libraryClockFaked
      const id = importNo(42)
      const t = yield* world({ id, network: { down: false }, reads: false })
      const leave = t.open()
      yield* settle
      t.leaveOut("row-2")
      yield* settle
      expect(t.region()).toEqual([["row-2"], 1])
      page.said.length = 0
      const before = t.epoch()
      const previousRegion = regionStateOf(id)(before)
      leave()
      // The step is gone (the draft was let go) before anything changes: what follows is not seen by a step on screen.
      yield* settle
      yield* libraryTimePasses("60 millis")
      expect(t.registry.getNodes().has(previousRegion)).toBe(true)
      // Away for less than the idle time: somebody else leaves row 5 out, and the tab's view is told.
      t.give(t.atRevision({ revision: 12, decisions: { "row-2": out, "row-5": out } }))
      yield* settle
      t.open()
      yield* settle
      // The region starts from what is shown, with a history of its own: not the region it was when the step left. It
      // was started again once, by the let-go, and nothing was said of another screen.
      expect([t.region(), t.epoch(), page.said]).toEqual([[["row-2", "row-5"], 0], before + 1, []])
    })
  )

  it.effect(
    "keeps a row whose save failed, says so once with Save again, and that button sends the same row once the import is read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      // The idle sweep reads Date.now and schedules a timer in effect/reactivity/AtomRegistry.ts:681 and :688.
      yield* libraryClockFaked
      const id = importNo(43)
      const network = { down: true }
      const t = yield* world({ id, network, reads: true })
      const leave = t.open()
      yield* settle
      page.said.length = 0
      page.actions.length = 0
      t.leaveOut("row-2")
      yield* settle
      // Sent once, failed: the row is still what the region shows, and the person is told it is not saved yet.
      expect([t.saves, t.region()[0], page.said]).toEqual([
        [{ over: {}, set: { "row-2": out }, clear: [] }],
        ["row-2"],
        ["Not saved yet"]
      ])
      expect(t.registry.get(rowsNotSavedOf(id))).toBe(1)
      // The button says what it does: it sends the row now, wherever the person is.
      const description = A.last(page.descriptions)
      assertTrue(O.isSome(description), "the refusal toast was recorded")
      assertTrue(O.isSome(description.value), "the refusal toast has its description")
      expect(description.value.value).toContain("Save again sends it now")
      // The network is back, the person has gone to another page, and presses Save again on what was said: the row
      // goes, as one that waited, over what the server may hold of it (nothing, when it was decided, or itself).
      const previousRegion = regionStateOf(id)(t.epoch())
      expect(t.registry.getNodes().has(previousRegion)).toBe(true)
      leave()
      yield* libraryTimePasses("300 millis")
      expect(t.registry.getNodes().has(previousRegion)).toBe(false)
      expect(t.registry.get(draftOf(id)).onScreen).toBe(false)
      network.down = false
      page.actions[0]?.()
      yield* settle
      expect(t.saves).toEqual([
        { over: {}, set: { "row-2": out }, clear: [] },
        { over: { "row-2": [O.none(), O.some(out)] }, set: { "row-2": out }, clear: [] }
      ])
      expect([t.registry.get(rowsNotSavedOf(id)), page.said]).toEqual([0, ["Not saved yet"]])
    })
  )
})
