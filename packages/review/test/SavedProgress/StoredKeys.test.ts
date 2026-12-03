/**
 * What this browser keeps for the review, pinned byte for byte before any file moves: the localStorage keys, the
 * IndexedDB database and store names, and the stored text of the saved progress and the row height. The rule that
 * would hurt if wrong: a move that changes a key orphans what the person kept, and a change to the stored text makes
 * it read as none and be overwritten. Every expected key and text here is written out, never built from the source.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { dual } from "effect/Function"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as TestSchema from "effect/testing/TestSchema"

import { vi } from "vitest"

import { Act, ActType } from "@inventory/review/Draft/values/Act.value"
import { ActPart } from "@inventory/review/Draft/values/ActPart.value"
import { AppliedHow, AppliedHowKind } from "@inventory/review/Draft/values/AppliedHow.value"
import { CellMark, CellMarkState } from "@inventory/review/Draft/values/CellMark.value"
import { CellText } from "@inventory/review/Draft/values/CellText.value"
import { ColumnKey } from "@inventory/review/Draft/values/ColumnKey.value"
import { CountStart } from "@inventory/review/Draft/values/CountStart.value"
import { Counts } from "@inventory/review/Draft/values/Counts.value"
import { Decided } from "@inventory/review/Draft/values/Decided.value"
import { DecisionFlags } from "@inventory/review/Draft/values/DecisionFlags.value"
import { DraftStep } from "@inventory/review/Draft/values/DraftStep.value"
import { Entry, EntryType } from "@inventory/review/Draft/values/Entry.value"
import { FacetStart } from "@inventory/review/Draft/values/FacetStart.value"
import { GroupHeading, GroupHeadingKind } from "@inventory/review/Draft/values/GroupHeading.value"
import { MarkSource } from "@inventory/review/Draft/values/MarkSource.value"
import { Patch, PatchKind } from "@inventory/review/Draft/values/Patch.value"
import { QueueEntry } from "@inventory/review/Draft/values/QueueEntry.value"
import { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"
import { ReviewDecisionFromFlags } from "@inventory/review/Draft/values/ReviewDecisionFromFlags.value"
import { ReviewDraft } from "@inventory/review/Draft/values/ReviewDraft.value"
import { ReviewState } from "@inventory/review/Draft/values/ReviewState.value"
import { RowKey } from "@inventory/review/Draft/values/RowKey.value"
import { RowPlace, RowPlaceKind, kept as keptPlace, leftOut } from "@inventory/review/Draft/values/RowPlace.value"
import { RowStatus, RowView } from "@inventory/review/Draft/values/RowView.value"
import { SavedDecisions } from "@inventory/review/Draft/values/SavedDecisions.value"
import { Step } from "@inventory/review/Draft/values/Step.value"
import { TotalCells } from "@inventory/review/Draft/values/TotalCells.value"
import { UndoStep } from "@inventory/review/Draft/values/UndoStep.value"
import { Variant } from "@inventory/review/Draft/values/Variant.value"
import { density } from "@inventory/review/Grid/Density.atoms"
import { Density } from "@inventory/review/Grid/values/Density.value"
import { kept } from "@inventory/review/Kept/Kept.atoms"
import { Card } from "@inventory/review/Queue/values/Card.value"
import { Place } from "@inventory/review/Queue/values/Place.value"
import { Activity } from "@inventory/review/Region/values/Activity.value"
import { ActivitySource, ActivityStep } from "@inventory/review/Region/values/ActivityStep.value"
import { Choice } from "@inventory/review/Region/values/Choice.value"
import { ColumnCandidate } from "@inventory/review/Region/values/ColumnCandidate.value"
import { ColumnMatch, ColumnMatchSource, ColumnMatchState } from "@inventory/review/Region/values/ColumnMatch.value"
import { ColumnSize } from "@inventory/review/Region/values/ColumnSize.value"
import { Confidence } from "@inventory/review/Region/values/Confidence.value"
import { Fact } from "@inventory/review/Region/values/Fact.value"
import { FilterId } from "@inventory/review/Region/values/FilterId.value"
import { Fix } from "@inventory/review/Region/values/Fix.value"
import { FixSource } from "@inventory/review/Region/values/FixSource.value"
import { HeldBy, HeldRow } from "@inventory/review/Region/values/HeldRow.value"
import {
  ChangeDecider,
  ChangeHow,
  ChangeSource,
  ImportChange
} from "@inventory/review/Region/values/ImportChange.value"
import { ImportResult } from "@inventory/review/Region/values/ImportResult.value"
import { Layout } from "@inventory/review/Region/values/Layout.value"
import { ListMode } from "@inventory/review/Region/values/ListMode.value"
import { Problem } from "@inventory/review/Region/values/Problem.value"
import { AnswerKind, ProblemAnswer } from "@inventory/review/Region/values/ProblemAnswer.value"
import { ProblemKind, ProblemTone } from "@inventory/review/Region/values/ProblemKind.value"
import { ReadyRow } from "@inventory/review/Region/values/ReadyRow.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { ReviewWords } from "@inventory/review/Region/values/ReviewWords.value"
import { RowStanding, RowStandingKind } from "@inventory/review/Region/values/RowStanding.value"
import { Why } from "@inventory/review/Region/values/Why.value"
import type { FileNotKept } from "@inventory/review/SavedProgress/SavedFile.browser"
import { dropFile, loadFile, saveFile } from "@inventory/review/SavedProgress/SavedFile.browser"
import { progressOf } from "@inventory/review/SavedProgress/SavedProgress.atoms"
import type { ProgressScope } from "@inventory/review/SavedProgress/SavedProgress.rules"
import { progressKey } from "@inventory/review/SavedProgress/SavedProgress.rules"
import { ProgressStep } from "@inventory/review/SavedProgress/values/ProgressStep.value"
import { SavedProgress } from "@inventory/review/SavedProgress/values/SavedProgress.value"
import { StoredFile } from "@inventory/review/SavedProgress/values/StoredFile.value"
import { StoredReview } from "@inventory/review/SavedProgress/values/StoredReview.value"
import { StoredStep } from "@inventory/review/SavedProgress/values/StoredStep.value"
import { UntickedRows } from "@inventory/review/SavedProgress/values/UntickedRows.value"
import { StorageTwin } from "@inventory/ui/StorageTwin"

// The browser's storage, which outlives a refresh.
const browser = vi.hoisted(() => {
  const items: Record<string, string> = {}
  const state = { items }
  Object.assign(globalThis, {
    window: {
      localStorage: {
        getItem: (key: string) => StorageTwin.getItem(state.items, key),
        setItem: (key: string, value: string) => {
          state.items[key] = value
        },
        removeItem: (key: string) => {
          delete state.items[key]
        }
      }
    }
  })
  return state
})

/** A test's pages share one scheduler, and a disposed page loses its queued work. */
const testPages = () => {
  const tasks = MutableHashSet.empty<() => void>()
  const page = Effect.acquireRelease(
    Effect.sync(() =>
      AtomRegistry.make({
        defaultIdleTTL: 400,
        scheduleTask: (task) => {
          const run = () => {
            MutableHashSet.remove(tasks, run)
            task()
          }
          MutableHashSet.add(tasks, run)
          return () => MutableHashSet.remove(tasks, run)
        }
      })
    ),
    (registry) => Effect.sync(() => registry.dispose())
  )
  const settle = Effect.sync(() => {
    for (const task of tasks) task()
  })
  return { page, settle }
}
const fresh = Effect.sync(() => {
  browser.items = {}
})

const dana: ProgressScope = { organizationId: "org_prairie", memberId: "mem_dana", screen: "import" }
const savedAt = DateTime.makeUnsafe("2026-11-29T12:00:00.000Z")

// Every case of the stored shape at once: a file with its sheet, each place a row can stand in, accepted, reverted and
// typed values, a step before with and without a decision, focus present and absent, redo, and unticked rows.
const full = SavedProgress.make({
  version: 1,
  step: "review",
  file: O.some(
    StoredFile.make({
      name: "items_messy.xlsx",
      size: ByteSize.bytes(1797),
      lastModified: DateTime.makeUnsafe(1_763_000_000_000),
      sheet: O.some("Inventory")
    })
  ),
  review: O.some(
    StoredReview.make({
      decisions: {
        "row-2": ReviewDecision.make({ edits: { qty: "2000" } }),
        "row-3": ReviewDecision.make({ place: keptPlace, accepted: ["sku"] }),
        "row-4": ReviewDecision.make({ place: leftOut(false), reverted: ["unit"] }),
        "row-5": ReviewDecision.make({ place: leftOut(true) })
      },
      undo: [
        StoredStep.make({
          label: "1 fix accepted",
          before: [
            ["row-3", O.none()],
            ["row-4", O.some(ReviewDecision.make({ place: keptPlace }))]
          ],
          focus: O.some("row-3")
        })
      ],
      redo: [StoredStep.make({ label: "1 row left out", before: [["row-5", O.none()]], focus: O.none() })]
    })
  ),
  unticked: { "unit:each": ["row-6", "row-7"] },
  decided: 3,
  needed: 7,
  savedAt
})
const fullText =
  '{"version":1,"step":"review","file":{"name":"items_messy.xlsx","size":1797,"lastModified":1763000000000,"sheet":"Inventory"},"review":{"decisions":{"row-2":{"edits":{"qty":"2000"}},"row-3":{"kept":true,"accepted":["sku"]},"row-4":{"out":true,"reverted":["unit"]},"row-5":{"out":true,"kept":true}},"undo":[{"label":"1 fix accepted","before":[["row-3",null],["row-4",{"kept":true}]],"focus":"row-3"}],"redo":[{"label":"1 row left out","before":[["row-5",null]],"focus":null}]},"unticked":{"unit:each":["row-6","row-7"]},"decided":3,"needed":7,"savedAt":"2026-11-29T12:00:00.000Z"}'

// A file with no sheet picked, nothing reviewed yet, and no unticked rows: the key is left out.
const chosen = SavedProgress.make({
  file: O.some(
    StoredFile.make({
      name: "items.csv",
      size: ByteSize.bytes(0),
      lastModified: DateTime.makeUnsafe(0),
      sheet: O.none()
    })
  ),
  savedAt
})
const chosenText =
  '{"version":1,"step":"upload","file":{"name":"items.csv","size":0,"lastModified":0,"sheet":null},"review":null,"decided":0,"needed":0,"savedAt":"2026-11-29T12:00:00.000Z"}'

const first = SavedProgress.first(savedAt)
const firstText =
  '{"version":1,"step":"upload","file":null,"review":null,"decided":0,"needed":0,"savedAt":"2026-11-29T12:00:00.000Z"}'

// The schemas' names as each was made before any moved: a moved file keeps the identity it had.
describe("the names of the stored schemas", () => {
  it("are those of the saved progress, as first written", () => {
    expect(S.resolveAnnotations(StoredStep)?.identifier).toBe("@beep/inventory/review/SavedProgress/StoredStep")
    expect(S.resolveAnnotations(StoredReview)?.identifier).toBe("@beep/inventory/review/SavedProgress/StoredReview")
    expect(S.resolveAnnotations(StoredFile)?.identifier).toBe("@beep/inventory/review/SavedProgress/StoredFile")
    expect(S.resolveAnnotations(ProgressStep)?.identifier).toBe("@beep/inventory/review/SavedProgress/ProgressStep")
    expect(S.resolveAnnotations(UntickedRows)?.identifier).toBe("@beep/inventory/review/SavedProgress/UntickedRows")
    expect(S.resolveAnnotations(SavedProgress)?.identifier).toBe("@beep/inventory/review/SavedProgress/SavedProgress")
  })

  it("are those of a decision as a draft stores it, as first written in ReviewDecision.schema.ts", () => {
    for (const [schema, name] of [
      [RowKey, "RowKey"],
      [ColumnKey, "ColumnKey"],
      [CellText, "CellText"],
      [RowPlaceKind, "RowPlaceKind"],
      [RowPlace, "RowPlace"],
      [ReviewDecision, "ReviewDecision"],
      [DecisionFlags, "DecisionFlags"],
      [ReviewDecisionFromFlags, "ReviewDecisionFromFlags"]
    ] as const)
      expect(S.resolveAnnotations(schema)?.identifier).toBe(`@beep/inventory/review/ReviewDecision/${name}`)
  })

  it("are those the counts' starts and a row's completed text had under internal/", () => {
    expect(S.resolveAnnotations(CountStart)?.identifier).toBe("@beep/inventory/review/internal/CountStart/CountStart")
    expect(S.resolveAnnotations(FacetStart)?.identifier).toBe("@beep/inventory/review/internal/CountStart/FacetStart")
    expect(S.resolveAnnotations(TotalCells)?.identifier).toBe("@beep/inventory/review/ReviewDraft/TotalCells")
  })

  it("are those of the review's shapes, as first written in ReviewRegion.schema.ts and internal/schema/", () => {
    const shapes = [
      [ProblemKind, "ProblemKind"],
      [ColumnCandidate, "ColumnCandidate"],
      [ColumnMatch, "ColumnMatch"],
      [Why, "Why"],
      [Fix, "Fix"],
      [Choice, "Choice"],
      [ProblemAnswer, "ProblemAnswer"],
      [Problem, "Problem"],
      [RowStanding, "RowStanding"],
      [ReviewRow, "ReviewRow"],
      [UndoStep, "UndoStep"],
      [ReviewState, "ReviewState"],
      [Step, "Step"],
      [Patch, "Patch"],
      [ActPart, "ActPart"],
      [Act, "Act"],
      [AppliedHow, "AppliedHow"],
      [CellMark, "CellMark"],
      [RowView, "RowView"],
      [Variant, "Variant"],
      [GroupHeading, "GroupHeading"],
      [Entry, "Entry"],
      [QueueEntry, "QueueEntry"],
      [Counts, "Counts"],
      [ImportChange, "ImportChange"],
      [ReadyRow, "ReadyRow"],
      [HeldRow, "HeldRow"],
      [ImportResult, "ImportResult"],
      [SavedDecisions, "SavedDecisions"],
      [DraftStep, "DraftStep"],
      [ReviewDraft, "ReviewDraft"],
      [ProblemTone, "ProblemTone"],
      [ColumnMatchState, "ColumnMatchState"],
      [ColumnMatchSource, "ColumnMatchSource"],
      [ColumnSize, "ColumnSize"],
      [FixSource, "FixSource"],
      [MarkSource, "MarkSource"],
      [Confidence, "Confidence"],
      [PatchKind, "PatchKind"],
      [ActType, "ActType"],
      [RowStatus, "RowStatus"],
      [AppliedHowKind, "AppliedHowKind"],
      [GroupHeadingKind, "GroupHeadingKind"],
      [RowStandingKind, "RowStandingKind"],
      [AnswerKind, "AnswerKind"],
      [CellMarkState, "CellMarkState"],
      [Decided, "Decided"],
      [EntryType, "EntryType"],
      [FilterId, "FilterId"],
      [ChangeSource, "ChangeSource"],
      [ChangeDecider, "ChangeDecider"],
      [ChangeHow, "ChangeHow"],
      [HeldBy, "HeldBy"],
      [ActivitySource, "ActivitySource"],
      [ActivityStep, "ActivityStep"],
      [Fact, "Fact"],
      [Activity, "Activity"],
      [ReviewWords, "ReviewWords"]
    ] as const
    expect(A.map(shapes, ([schema]) => S.resolveAnnotations(schema)?.identifier)).toEqual(
      A.map(shapes, ([, name]) => `@beep/inventory/review/ReviewRegion/${name}`)
    )
    expect(S.resolveAnnotations(Layout)?.identifier).toBe("@beep/inventory/review/parts/Layout")
    expect(S.resolveAnnotations(ListMode)?.identifier).toBe("@beep/inventory/review/parts/ListMode")
    // The row height's, as `Density.atoms.ts` gave it before it moved to `Grid/values/Density.value.ts`.
    expect(S.resolveAnnotations(Density)?.identifier).toBe("@beep/inventory/review/Density/Density")
    // A phone queue's place and card, as `internal/ReviewQueue.tsx` gave them before they moved to `Queue/values/`.
    expect(S.resolveAnnotations(Place)?.identifier).toBe("@beep/inventory/review/ReviewQueue/Place")
    expect(S.resolveAnnotations(Card)?.identifier).toBe("@beep/inventory/review/ReviewQueue/Card")
  })

  it("hold a phone's queue to a group or a row, the two cases of Entry it was first built from", () => {
    expect(
      S.toJsonSchemaDocument(QueueEntry).definitions["@beep/inventory/review/ReviewRegion/QueueEntry"]
    ).toMatchObject({
      anyOf: [
        { $ref: "#/$defs/@beep~1inventory~1review~1ReviewRegion~1GroupEntry" },
        { $ref: "#/$defs/@beep~1inventory~1review~1ReviewRegion~1RowEntry" }
      ]
    })
  })
})

describe("the localStorage key of saved progress", () => {
  it("is progress:v1 with the organization, the member and the screen", () => {
    expect(progressKey(dana)).toBe("progress:v1:org_prairie:mem_dana:import")
  })

  it("escapes only the separator and the escape character in each part", () => {
    expect(progressKey({ organizationId: "org:a%b", memberId: "mem 1", screen: "import" })).toBe(
      "progress:v1:org%3Aa%25b:mem 1:import"
    )
  })

  it.effect("is where a write lands, as the stored text", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const { page, settle } = testPages()
        yield* fresh
        const here = yield* page
        here.set(progressOf(O.some(dana)), O.some(full))
        yield* settle
        expect(browser.items).toEqual({ "progress:v1:org_prairie:mem_dana:import": fullText })
        expect((yield* page).get(progressOf(O.some(dana)))).toEqual(O.some(full))
      })
    )
  )
})

describe("the stored text of saved progress", () => {
  const asText = new TestSchema.Asserts(S.fromJsonString(SavedProgress))

  for (const [name, value, text] of [
    ["every case filled in", full, fullText],
    ["a file with no sheet and nothing reviewed", chosen, chosenText],
    ["the first save", first, firstText]
  ] as const)
    it.effect(
      `decodes and encodes ${name} byte for byte`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        yield* asText.decoding().succeedEffect(text, value)
        yield* asText.encoding().succeedEffect(value, text)
      })
    )

  // An older or newer version, or text that is not JSON, reads as none, is left as it is, and the next write
  // replaces it.
  for (const [name, stale] of [
    ["version 0", '{"version":0,"step":"review"}'],
    ["version 2", Str.replace('"version":1', '"version":2')(fullText)],
    ["text that is not JSON", "not json"]
  ] as const)
    it.effect(`reads ${name} as none, and the next write replaces it`, () =>
      Effect.scoped(
        Effect.gen(function* () {
          const { page, settle } = testPages()
          yield* fresh
          browser.items["progress:v1:org_prairie:mem_dana:import"] = stale
          const here = yield* page
          expect(here.get(progressOf(O.some(dana)))).toEqual(O.none())
          yield* settle
          expect(browser.items).toEqual({ "progress:v1:org_prairie:mem_dana:import": stale })
          here.set(progressOf(O.some(dana)), O.some(first))
          yield* settle
          expect(browser.items).toEqual({ "progress:v1:org_prairie:mem_dana:import": firstText })
        })
      )
    )
})

// Records every name the code asks IndexedDB for. A request answers once its transaction commits.
const namedFiles = () => {
  const records: Record<string, unknown> = {}
  const opened: Array<readonly [string, number]> = []
  const created: Array<string> = []
  const used: Array<string> = []
  const pending: Array<() => void> = []
  let storeExists = false
  const db = {
    createObjectStore: (name: string) => {
      created.push(name)
      storeExists = true
    },
    close: () => undefined,
    transaction: (name: string) => {
      used.push(name)
      let write = () => {}
      const tx = {
        oncomplete: () => undefined,
        onabort: () => undefined,
        onerror: () => undefined,
        objectStore: (store: string) => {
          used.push(store)
          return {
            get: (key: string) => ({ result: records[key] }),
            put: (value: unknown, key: string) => {
              write = () => {
                records[key] = value
              }
              return { result: key }
            },
            delete: (key: string) => {
              write = () => {
                delete records[key]
              }
              return { result: undefined }
            }
          }
        }
      }
      pending.push(() => {
        write()
        tx.oncomplete()
      })
      return tx
    }
  }
  const factory = {
    open: dual(2, (name: string, version: number) => {
      opened.push([name, version])
      const request = { result: db, onupgradeneeded: () => undefined, onsuccess: () => undefined }
      pending.push(() => {
        if (!storeExists) request.onupgradeneeded()
        request.onsuccess()
      })
      return request
    })
  }
  const run = Effect.fnUntraced(function* <A, E>(work: Effect.Effect<A, E>): Effect.fn.Return<A, E> {
    const fiber = yield* Effect.forkChild(work, { startImmediately: true })
    // The open, then the transaction.
    for (const _ of [0, 1]) {
      const next = pending.shift()
      assertDefined(next)
      next()
    }
    return yield* Fiber.join(fiber)
  })
  return { factory, records, opened, created, used, run }
}

describe("the chosen file kept in IndexedDB", () => {
  it.effect(
    "is in the database saved-progress, version 1, store files, under the progress key",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, FileNotKept> {
        const db = namedFiles()
        vi.stubGlobal("indexedDB", db.factory)
        const file = new File(["sku,qty"], "items.csv")
        yield* db.run(saveFile(dana, file))
        expect(R.keys(db.records)).toEqual(["progress:v1:org_prairie:mem_dana:import"])
        const loaded = yield* db.run(loadFile(dana))
        expect(loaded).toEqual(O.some(file))
        yield* db.run(dropFile(dana))
        expect(R.keys(db.records)).toEqual([])
        expect(db.opened).toEqual([
          ["saved-progress", 1],
          ["saved-progress", 1],
          ["saved-progress", 1]
        ])
        expect(db.created).toEqual(["files"])
        expect(db.used).toEqual(["files", "files", "files", "files", "files", "files"])
      },
      Effect.ensuring(Effect.sync(() => vi.unstubAllGlobals()))
    )
  )
})

describe("a value kept by another screen", () => {
  it.effect("is under the key its caller gives, as is, and none is no entry", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const { page, settle } = testPages()
        yield* fresh
        const waiting = kept({
          key: "progress:v1:org_prairie:mem_dana:items",
          schema: S.OptionFromNullOr(S.String),
          defaultValue: () => O.none<string>()
        })
        const here = yield* page
        here.set(waiting, O.some("row-2"))
        yield* settle
        expect(browser.items).toEqual({ "progress:v1:org_prairie:mem_dana:items": '"row-2"' })
        here.set(waiting, O.none())
        yield* settle
        expect(browser.items).toEqual({})
      })
    )
  )
})

describe("the row height kept in this browser", () => {
  it.effect(
    "is under review-density, as a JSON string of Compact or Comfortable, and reads the lower-case words kept before",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const { page, settle } = testPages()
          yield* fresh
          const here = yield* page
          here.set(density, "Comfortable")
          yield* settle
          expect(browser.items).toEqual({ "review-density": '"Comfortable"' })
          here.set(density, "Compact")
          yield* settle
          expect(browser.items).toEqual({ "review-density": '"Compact"' })
          browser.items["review-density"] = '"comfortable"'
          expect((yield* page).get(density)).toBe("Comfortable")
          browser.items["review-density"] = '"Comfortable"'
          expect((yield* page).get(density)).toBe("Comfortable")
        })
      )
  )

  it.effect(
    "accepts only the two words",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const words = new TestSchema.Asserts(Density)
      yield* words.decoding().succeedEffect("Compact")
      yield* words.decoding().succeedEffect("Comfortable")
      const refused = yield* Effect.flip(S.decodeUnknownEffect(Density)("tall"))
      expect(S.isSchemaError(refused)).toBe(true)
    })
  )

  for (const [name, stale] of [
    ["a word it does not know", '"tall"'],
    ["an unknown bare word", "tall"],
    ["a number", "42"],
    ["text that is not JSON", "not json"]
  ] as const)
    it.effect(`reads ${name} as Compact and leaves it as it is`, () =>
      Effect.scoped(
        Effect.gen(function* () {
          const { page, settle } = testPages()
          yield* fresh
          browser.items["review-density"] = stale
          expect((yield* page).get(density)).toBe("Compact")
          yield* settle
          expect(browser.items).toEqual({ "review-density": stale })
        })
      )
    )
})
