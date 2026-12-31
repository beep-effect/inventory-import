/**
 * What the Review step works its review out from: the staged rows, and the choices, stored items, created rows and
 * suggestions of the model's read of the import (`ImportReview`), never the import's view (`GET /imports/:id`, which
 * every page here leaves unanswered: asked, it dies). A read that comes back with the same values keeps the input
 * worked out before.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { readerTags } from "@beep/locale/LocaleTag"

import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { suggestedByRule } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"
import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { importTableOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { importReviewOf } from "@inventory/catalog-web/Import/Imports.atoms"
import {
  liveReviewPressOf,
  liveReviewWaitingOf,
  onceActsAnswered
} from "@inventory/catalog-web/Review/LiveReview.atoms"
import { reviewInputOf } from "@inventory/catalog-web/Review/ReviewDraft.atoms"
import { currentLiveReviewOf, recheckOf } from "@inventory/catalog-web/Review/ReviewStep.atoms"
import { readerLanguage } from "@inventory/client/Reader.atoms"
import { settle } from "@inventory/client/TestWorld"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { Act } from "@inventory/review/Draft/values/Act.value"
import { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"

import { importId, registryOnTestClock, registryStart } from "../support/catalog.ts"
import { modelWorld } from "../support/modelWorld.ts"
import { installTabStorage } from "../support/tabStorage.ts"

type MemberClient = Context.Service.Shape<typeof CatalogMemberApi.Client>
type ReviewCall = MemberClient["ImportReview"]

const owner = Member.make({
  id: MemberId.make("mem_dana"),
  name: "Dana Whitfield",
  role: "editor",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Prairie"
})

const marcus = Member.make(Struct.assign(owner, { id: MemberId.make("mem_marcus"), name: "Marcus Oyelaran" }))

const table = StagedTable.make({
  fileName: "items.csv",
  kind: "Csv",
  sheet: O.none(),
  headerRowNumber: 1,
  columns: [{ index: 0, letter: "A", label: "SKU" }],
  rows: [
    { rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] },
    { rowNumber: 3, cells: [StagedCell.make({ text: "NUT", shown: O.none() })] }
  ],
  notes: []
})

const nameSuggestion = (id: string) =>
  Suggestion.cases.Name.make({
    id: SuggestionId.make(id),
    rowId: RowId.make("row-3"),
    rowNumber: 3,
    from: "",
    to: "Hex nut",
    by: suggestedByRule,
    confidence: "Low",
    basis: ProposalEvidence.cases.Legacy.make({ text: "Description names a nut" })
  })

/** A suggestion the model stores for the import before the page opens. */
const stored = nameSuggestion("00000000-0000-4000-8000-000000000003")

/** The model's read as these tests make it: the read the model answers, with one created row and one suggestion. */
const modelParts = { createdIds: ["row-2"], suggestions: [stored] }

/**
 * A page whose model answers `ImportReview` with `modelParts` laid on the read it would give, and counts each time it
 * is asked; `takenKeys` holds the codes it says are taken; its HTTP client answers the staged rows, and nothing else.
 */
const reviewPage = Effect.fnUntraced(function* (): Effect.fn.Return<
  {
    readonly registry: AtomRegistry.AtomRegistry
    readonly reads: MutableRef.MutableRef<number>
    readonly takenKeys: MutableRef.MutableRef<ReadonlyArray<string>>
    /** Who the model says made each change, where a test says another than it holds. */
    readonly namesByChange: MutableRef.MutableRef<R.ReadonlyRecord<string, string>>
    /** Marcus leaves a row out, and the page asks for its review again. */
    readonly marcusLeavesOut: (row: string) => Effect.Effect<void, never, Scope.Scope>
  },
  never,
  Scope.Scope
> {
  yield* installTabStorage()
  const world = yield* modelWorld({ importId, table, owner, members: [owner, marcus] })
  const member = yield* world.memberAs(owner)
  const reads = MutableRef.make(0)
  const takenKeys = MutableRef.make<ReadonlyArray<string>>([])
  const namesByChange = MutableRef.make<R.ReadonlyRecord<string, string>>({})
  const review: ReviewCall = (...args: Parameters<ReviewCall>) =>
    Effect.suspend(() => {
      MutableRef.update(reads, Num.increment)
      return Effect.map(member.ImportReview(...args), (read) =>
        Struct.assign(read, {
          ...modelParts,
          takenKeys: takenKeys.current,
          namesByChange: { ...read.namesByChange, ...namesByChange.current }
        })
      )
    })
  const registry = yield* registryOnTestClock({
    ...registryStart,
    signedIn: O.some(Atom.make(O.some(owner))),
    model: O.some({
      ...member,
      ImportReview: review,
      DecideRow: (...args: Parameters<typeof member.DecideRow>) =>
        Effect.tap(member.DecideRow(...args), () => world.drain)
    }),
    endpoints: {
      imports: {
        table: () => Effect.succeed(table)
      }
    }
  })
  const marcusLeavesOut = Effect.fnUntraced(function* (row: string): Effect.fn.Return<void, never, Scope.Scope> {
    const colleague = yield* world.memberAs(marcus)
    yield* colleague
      .DecideRow({
        importId,
        row: RowId.make(row),
        step: `marcus-${row}`,
        opening: 0,
        sawGroup: 0,
        covered: false,
        asItReads: false,
        saw: 0,
        sawUndone: 0,
        flags: '{"out":true}',
        madeOn: 0,
        label: "Leave out",
        redoes: O.none(),
        notice: ""
      })
      .pipe(Effect.orDie)
    yield* world.drain
    yield* readAgain(registry)
  })
  return { registry, reads, takenKeys, namesByChange, marcusLeavesOut }
})

/** Asks for the import's review again and waits for the answer. */
const readAgain = Effect.fnUntraced(function* (registry: AtomRegistry.AtomRegistry): Effect.fn.Return<void> {
  registry.refresh(importReviewOf(importId))
  yield* AtomRegistry.getResult(registry, importReviewOf(importId), { suspendOnWaiting: true }).pipe(Effect.orDie)
  yield* settle
})

/** Mounts what the review is worked out from and waits for the model's read and the staged rows. */
const opened = Effect.fnUntraced(function* (registry: AtomRegistry.AtomRegistry): Effect.fn.Return<void> {
  registry.mount(reviewInputOf(importId))
  registry.mount(recheckOf(importId))
  yield* AtomRegistry.getResult(registry, importReviewOf(importId), { suspendOnWaiting: true }).pipe(Effect.orDie)
  yield* AtomRegistry.getResult(registry, importTableOf(importId), { suspendOnWaiting: true }).pipe(Effect.orDie)
  yield* settle
})

describe("what the review is worked out from", () => {
  it.effect(
    "is the model's read of the import and the staged rows, with the import's view never asked",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { registry } = yield* reviewPage()
      yield* opened(registry)
      const read = importReviewOf(importId).peek(registry)
      const input = registry.get(reviewInputOf(importId))
      assertSome(
        O.map(input, (worked) => ({
          table: worked.table,
          createdIds: worked.createdIds,
          suggestions: worked.suggestions
        })),
        { table, createdIds: ["row-2"], suggestions: [stored] }
      )
      // The choices and stored items are the read's own, as the model answered them.
      assertSome(
        O.map(
          O.all({ read, input }),
          ({ read, input }) => [input.choices === read.choices, input.storedItems === read.storedItems] as const
        ),
        [true, true]
      )
      // The row check a cell editor runs is built from the same input.
      assertSome(registry.get(recheckOf(importId)).pipe(O.map(() => true)), true)
    })
  )

  it.effect(
    "stays the same object when the model's read comes back with the same values",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { registry, reads } = yield* reviewPage()
      yield* opened(registry)
      const first = registry.get(reviewInputOf(importId))
      registry.refresh(importReviewOf(importId))
      yield* AtomRegistry.getResult(registry, importReviewOf(importId), { suspendOnWaiting: true }).pipe(Effect.orDie)
      yield* settle
      const second = registry.get(reviewInputOf(importId))
      // Read twice, decoded anew each time: the 50,000 rows are not worked out again.
      expect(MutableRef.get(reads)).toBe(2)
      assertSome(
        O.map(O.all({ first, second }), ({ first, second }) => first === second),
        true
      )
    })
  )

  it.effect(
    "is worked out again when a code was taken since",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { registry, takenKeys } = yield* reviewPage()
      yield* opened(registry)
      const keysNow = () => O.map(registry.get(reviewInputOf(importId)), (input) => input.takenKeys)
      assertSome(keysNow(), [])
      MutableRef.set(takenKeys, ["aaa-0001"])
      registry.refresh(importReviewOf(importId))
      yield* AtomRegistry.getResult(registry, importReviewOf(importId), { suspendOnWaiting: true }).pipe(Effect.orDie)
      yield* settle
      assertSome(keysNow(), ["aaa-0001"])
    })
  )
})

/**
 * The review of the open page: how many times it was worked out, and its rows as they are drawn. The times are counted
 * by object, as a review worked out again holds equal values and is a new one all the same.
 */
const drawn = Effect.fnUntraced(function* (registry: AtomRegistry.AtomRegistry): Effect.fn.Return<{
  readonly times: () => number
  readonly rows: () => ReadonlyArray<ReviewRow>
}> {
  const review = currentLiveReviewOf(importId)
  const pictures = MutableRef.make(A.empty<unknown>())
  registry.subscribe(
    review,
    O.map(({ current }) =>
      MutableRef.update(pictures, (seen) =>
        O.exists(A.last(seen), (last) => last === current) ? seen : A.append(seen, current)
      )
    ),
    { immediate: true }
  )
  yield* opened(registry)
  return {
    times: () => MutableRef.get(pictures).length,
    rows: () => O.match(registry.get(review), { onNone: A.empty<ReviewRow>, onSome: ({ rows }) => rows })
  }
})

/** Waits until no press of this tab is on its way: how many are still unsaved. */
const onceSaved = Effect.fnUntraced(function* (registry: AtomRegistry.AtomRegistry): Effect.fn.Return<number> {
  yield* settle
  yield* onceActsAnswered({ registry, id: importId })
  yield* settle
  return registry.get(liveReviewWaitingOf(importId))
})

/** The names shown for who decided the two rows. */
const namesOn = (rows: ReadonlyArray<ReviewRow>) => A.map(rows, ({ decidedBy }) => decidedBy)

const leaveOut = Act.cases.Row.make({
  type: "Row",
  step: "leave-out-2",
  row: "row-2",
  label: "Leave out row 2",
  decision: ReviewDecision.make({ place: { kind: "LeftOut", wasKept: false } })
})

describe("the review of every row", () => {
  it.effect(
    "is worked out once for a press, from the press until its save is read back with who made it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { registry, reads } = yield* reviewPage()
      const { times, rows } = yield* drawn(registry)
      expect([times(), namesOn(rows())]).toEqual([1, [O.none(), O.none()]])
      const asked = MutableRef.get(reads)
      registry.set(liveReviewPressOf(importId), leaveOut)
      const unsaved = yield* onceSaved(registry)
      expect(unsaved).toBe(0)
      yield* readAgain(registry)
      expect(MutableRef.get(reads)).toBeGreaterThan(asked)
      expect([times(), namesOn(rows())]).toEqual([2, [O.some("Dana Whitfield"), O.none()]])
    })
  )

  it.effect(
    "is worked out again when a colleague decides a row, and names them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { registry, marcusLeavesOut } = yield* reviewPage()
      const { times, rows } = yield* drawn(registry)
      yield* marcusLeavesOut("row-3")
      expect([times(), namesOn(rows())]).toEqual([2, [O.none(), O.some("Marcus Oyelaran")]])
    })
  )

  it.effect(
    "says the name the last read gives for a decision that stays, without being worked out again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { registry, namesByChange } = yield* reviewPage()
      const { times, rows } = yield* drawn(registry)
      registry.set(liveReviewPressOf(importId), leaveOut)
      yield* onceSaved(registry)
      MutableRef.set(namesByChange, { "1": "Marcus Oyelaran" })
      yield* readAgain(registry)
      expect([times(), namesOn(rows())]).toEqual([2, [O.some("Marcus Oyelaran"), O.none()]])
    })
  )

  it.effect(
    "says its rows in the reader's language once it changes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { registry } = yield* reviewPage()
      const { rows } = yield* drawn(registry)
      const said = () => A.map(rows(), (row) => O.map(ReviewRow.problemOf(row), ({ reason }) => reason))
      const english = said()
      registry.set(readerLanguage, readerTags.spanish)
      yield* settle
      const spanish = said()
      expect(spanish).not.toEqual(english)
    })
  )
})
