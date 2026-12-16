/**
 * The assistant's conversation for one table as this browser keeps it, pinned as text: the key it is kept under, the
 * record as version 2 writes it with every field, and what a record of a version it does not know reads as. A change to
 * either that this file does not follow would drop the person's conversation and its Undo buttons after a release.
 * Version 1, converted on the way back, is pinned in `Conversation.test.ts`.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { onTestFinished, vi } from "vitest"

import { FilterChange, HideChange, SortChange } from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import { conversationKey } from "@inventory/catalog-web/Assistant/Conversation.rules"
import { Applied } from "@inventory/catalog-web/Assistant/values/Applied.value"
import { Conversation } from "@inventory/catalog-web/Assistant/values/Conversation.value"
import { Entry } from "@inventory/catalog-web/Assistant/values/Entry.value"
import { NewEntry, savedEntry } from "@inventory/catalog-web/Assistant/values/NewEntry.value"
import { Patch } from "@inventory/catalog-web/Assistant/values/Patch.value"
import { Sort } from "@inventory/catalog-web/Assistant/values/Sort.value"
import { ViewFilter } from "@inventory/catalog-web/Assistant/values/ViewFilter.value"
import { ViewState } from "@inventory/catalog-web/Assistant/values/ViewState.value"
import { StorageTwin } from "@inventory/ui/StorageTwin"

import { readConversation, writeConversation } from "../../src/Assistant/Conversation.browser.ts"

/** The global `localStorage` the conversation reads, over `kept`. */
const keptIn = (kept: Record<string, string>): void => {
  // Put back once the test ends, failed or not, so a stub never reaches the next test.
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => StorageTwin.getItem(kept, key),
    setItem: (key: string, value: string) => {
      kept[key] = value
    },
    removeItem: (key: string) => {
      delete kept[key]
    }
  })
}

const key = "progress:v1:org_prairie:mem_dana:assistant%3Aitems"

// Every outcome, who answered as each case and as nobody, a note and a reason there and not, one change applied. Made
// inside each test, so a stored shape that changes fails there and not where the file is loaded.
const conversation = (): Conversation =>
  Conversation.make({
    entries: [
      Entry.make({
        id: "ask-1",
        prompt: "hide cost",
        outcome: "Applied",
        answeredBy: O.some(AnsweredBy.cases.Rules.make({ reason: "No AI key is set up." })),
        note: O.some("n"),
        reason: O.none(),
        applied: [
          Applied.make({
            change: HideChange.make({ kind: "Hide", column: "unitCost" }),
            label: "Hid Unit cost",
            patch: Patch.make({ visibility: O.some({ unitCost: true }) }),
            removed: false
          })
        ],
        undone: false
      }),
      Entry.make({
        id: "ask-2",
        prompt: "x",
        outcome: "Refused",
        answeredBy: O.some(
          AnsweredBy.cases.Model.make({ provider: "OpenRouter", model: "anthropic/claude-haiku", fallback: true })
        ),
        note: O.none(),
        reason: O.some("r"),
        applied: [],
        undone: true
      }),
      Entry.make({
        id: "ask-3",
        prompt: "y",
        outcome: "Failed",
        answeredBy: O.none(),
        note: O.none(),
        reason: O.none(),
        applied: [],
        undone: false
      })
    ],
    visibility: { unitCost: false }
  })

const oldConversationText =
  `{"version":2,"entries":[{"id":"ask-1","prompt":"hide cost","outcome":"applied","answeredBy":{"_tag":"Rules",` +
  `"reason":"No AI key is set up."},"note":"n","reason":null,"applied":[{"change":{"kind":"hide","column":"unitCost"},` +
  `"label":"Hid Unit cost","patch":{"visibility":{"unitCost":true}},"removed":false}],"undone":false},{"id":"ask-2",` +
  `"prompt":"x","outcome":"refused","answeredBy":{"_tag":"Model","provider":"openrouter",` +
  `"model":"anthropic/claude-haiku","fallback":true},"note":null,"reason":"r","applied":[],"undone":true},` +
  `{"id":"ask-3","prompt":"y","outcome":"failed","answeredBy":null,"note":null,"reason":null,"applied":[],` +
  `"undone":false}],"visibility":{"unitCost":false}}`

const conversationText = pipe(
  oldConversationText,
  Str.replace('"outcome":"applied"', '"outcome":"Applied"'),
  Str.replace('"outcome":"refused"', '"outcome":"Refused"'),
  Str.replace('"outcome":"failed"', '"outcome":"Failed"'),
  Str.replace('"kind":"hide"', '"kind":"Hide"'),
  Str.replace('"provider":"openrouter"', '"provider":"OpenRouter"')
)

describe("the assistant's conversation as this browser keeps it", () => {
  it("is kept under the person's scope and the table's name", () => {
    expect(conversationKey({ organizationId: "org_prairie", memberId: "mem_dana" }, "items")).toBe(key)
  })

  it("reads the earlier vocabulary and writes the current one", () => {
    const kept: Record<string, string> = R.singleton(key, oldConversationText)
    keptIn(kept)
    writeConversation(key, readConversation(key))
    expect(kept).toEqual(R.singleton(key, conversationText))
  })

  it("is written as version 2 in this text, and read back to the same conversation", () => {
    const kept: Record<string, string> = R.empty<string, string>()
    keptIn(kept)
    writeConversation(key, conversation())
    expect(kept).toEqual(R.singleton(key, conversationText))
    expect(readConversation(key)).toEqual(conversation())
  })

  it("requires a reason for a new failure and keeps it through storage", () => {
    const failure = NewEntry.cases.Failed.make({
      id: "ask-4",
      prompt: "sort by cost",
      reason: "The request timed out."
    })
    expect(NewEntry.decodeUnknownOption({ ...failure, reason: null })).toEqual(O.none())
    expect(NewEntry.decodeOption({ ...failure, reason: "" })).toEqual(O.none())
    const kept: Record<string, string> = R.empty<string, string>()
    keptIn(kept)
    writeConversation(key, Conversation.make({ entries: [savedEntry(failure)] }))
    expect(A.map(readConversation(key).entries, (entry) => entry.reason)).toEqual([O.some("The request timed out.")])
  })

  it.each([1, 2])("preserves the display fields of older refused and failed entries in version %i", (version) => {
    keptIn(
      R.singleton(
        key,
        `{"version":${version},"visibility":{},"entries":[` +
          '{"id":"1","prompt":"x","outcome":"refused","answeredBy":null,"note":null,"reason":"Unavailable","applied":[],"undone":true},' +
          '{"id":"2","prompt":"y","outcome":"failed","answeredBy":null,"note":null,"reason":null,"applied":[],"undone":false}]}'
      )
    )
    expect(A.map(readConversation(key).entries, (entry) => [entry.outcome, entry.applied, entry.reason])).toEqual([
      ["Refused", [], O.some("Unavailable")],
      ["Failed", [], O.none()]
    ])
  })

  it("before anything is asked, is this text", () => {
    const kept: Record<string, string> = R.empty<string, string>()
    keptIn(kept)
    writeConversation(key, Conversation.empty)
    expect(kept).toEqual(R.singleton(key, `{"version":2,"entries":[],"visibility":{}}`))
  })

  it("of a version it does not know, or not a conversation, starts empty and is erased", () => {
    for (const text of [`{"version":3,"entries":[],"visibility":{}}`, `{"entries":[]}`, "{"]) {
      const kept: Record<string, string> = R.singleton(key, text)
      keptIn(kept)
      expect(readConversation(key)).toEqual(Conversation.empty)
      expect(kept).toEqual({})
    }
  })
})

it("undoes a request in reverse and keeps a later sort and the saved removal flags", () => {
  keptIn({})
  const restore = Patch.to.schema.fields.filterRestore.schema.cases.Column
  const filter = (value: string) => ViewFilter.make({ id: "name", filterId: "name-0", operator: "iLike", value })
  const filtered = (input: {
    readonly text: string
    readonly previous: ReadonlyArray<ViewFilter>
    readonly removed: boolean
  }) =>
    Applied.make({
      change: FilterChange.make({ kind: "Filter", column: "name", operator: "iLike", values: [input.text] }),
      label: `Filter by ${input.text}`,
      patch: Patch.make({ filterRestore: restore.make({ column: "name", filters: input.previous }) }),
      removed: input.removed
    })
  const first = filtered({ text: "bolt", previous: [], removed: false })
  const removed = filtered({ text: "washer", previous: [filter("bolt")], removed: true })
  const last = filtered({ text: "nut", previous: [filter("washer")], removed: false })
  const cost = Sort.make({ id: "unitCost", desc: true })
  const appliedSort = Applied.make({
    change: SortChange.make({ kind: "Sort", column: "name", direction: "Asc" }),
    label: "Sort by name",
    patch: Patch.make({ sorting: O.some([]) })
  })
  const later = Applied.make({
    change: SortChange.make({ kind: "Sort", column: "unitCost", direction: "Desc" }),
    label: "Sort by cost",
    patch: Patch.make({ sorting: O.some([Sort.make({ id: "name", desc: false })]) })
  })
  const request = Entry.make({
    id: "ask-1",
    prompt: "Find fasteners",
    outcome: "Applied",
    answeredBy: O.none(),
    note: O.none(),
    reason: O.none(),
    applied: [first, removed, last, appliedSort]
  })
  const laterRequest = Entry.make(Struct.assign(request, { id: "ask-2", prompt: "Sort by cost", applied: [later] }))
  const view = ViewState.make({ sorting: [cost], search: "", filters: [filter("nut")], visibility: {} })
  const { entry, next } = Entry.undo({ entry: request, now: view, before: [], after: [later.change] })
  expect(next).toEqual(ViewState.make(Struct.assign(view, { filters: [] })))
  writeConversation(key, Conversation.make({ entries: [entry, laterRequest] }))
  expect(
    A.map(readConversation(key).entries, ({ undone, applied }) => ({
      undone,
      removed: A.map(applied, (one) => one.removed)
    }))
  ).toEqual([
    { undone: true, removed: [true, true, true, true] },
    { undone: false, removed: [false] }
  ])
})
