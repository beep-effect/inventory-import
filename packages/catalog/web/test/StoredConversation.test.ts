/**
 * The assistant's conversation for one table as this browser keeps it, pinned as text: the key it is kept under, the
 * record as version 2 writes it with every field, and what a record of a version it does not know reads as. A change to
 * either that this file does not follow would drop the person's conversation and its Undo buttons after a release.
 * Version 1, converted on the way back, is pinned in `Conversation.test.ts`.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { vi } from "vitest"

import { HideChange } from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import {
  Applied,
  Conversation,
  Entry,
  conversationKey,
  emptyConversation,
  readConversation,
  writeConversation
} from "@inventory/catalog-web/Conversation"
import { Patch } from "@inventory/catalog-web/TableViewState"
import { StorageTwin } from "@inventory/ui/StorageTwin"

/** The global `localStorage` the conversation reads, over `kept`. */
const keptIn = (kept: Record<string, string>): void => {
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
        outcome: "applied",
        answeredBy: O.some(AnsweredBy.cases.Rules.make({ reason: "No AI key is set up." })),
        note: O.some("n"),
        reason: O.none(),
        applied: [
          Applied.make({
            change: HideChange.make({ kind: "hide", column: "unitCost" }),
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
        outcome: "refused",
        answeredBy: O.some(
          AnsweredBy.cases.Model.make({ provider: "openrouter", model: "anthropic/claude-haiku", fallback: true })
        ),
        note: O.none(),
        reason: O.some("r"),
        applied: [],
        undone: true
      }),
      Entry.make({
        id: "ask-3",
        prompt: "y",
        outcome: "failed",
        answeredBy: O.none(),
        note: O.none(),
        reason: O.none(),
        applied: [],
        undone: false
      })
    ],
    visibility: { unitCost: false }
  })

const conversationText =
  `{"version":2,"entries":[{"id":"ask-1","prompt":"hide cost","outcome":"applied","answeredBy":{"_tag":"Rules",` +
  `"reason":"No AI key is set up."},"note":"n","reason":null,"applied":[{"change":{"kind":"hide","column":"unitCost"},` +
  `"label":"Hid Unit cost","patch":{"visibility":{"unitCost":true}},"removed":false}],"undone":false},{"id":"ask-2",` +
  `"prompt":"x","outcome":"refused","answeredBy":{"_tag":"Model","provider":"openrouter",` +
  `"model":"anthropic/claude-haiku","fallback":true},"note":null,"reason":"r","applied":[],"undone":true},` +
  `{"id":"ask-3","prompt":"y","outcome":"failed","answeredBy":null,"note":null,"reason":null,"applied":[],` +
  `"undone":false}],"visibility":{"unitCost":false}}`

describe("the assistant's conversation as this browser keeps it", () => {
  it("is kept under the person's scope and the table's name", () => {
    expect(conversationKey({ organizationId: "org_prairie", memberId: "mem_dana" }, "items")).toBe(key)
  })

  it("kept as this text, is read and written again as the same text", () => {
    const kept: Record<string, string> = { [key]: conversationText }
    keptIn(kept)
    writeConversation(key, readConversation(key))
    expect(kept).toEqual({ [key]: conversationText })
    vi.unstubAllGlobals()
  })

  it("is written as version 2 in this text, and read back to the same conversation", () => {
    const kept: Record<string, string> = {}
    keptIn(kept)
    writeConversation(key, conversation())
    expect(kept).toEqual({ [key]: conversationText })
    expect(readConversation(key)).toEqual(conversation())
    vi.unstubAllGlobals()
  })

  it("before anything is asked, is this text", () => {
    const kept: Record<string, string> = {}
    keptIn(kept)
    writeConversation(key, emptyConversation)
    expect(kept).toEqual({ [key]: `{"version":2,"entries":[],"visibility":{}}` })
    vi.unstubAllGlobals()
  })

  it("of a version it does not know, or not a conversation, starts empty and is erased", () => {
    for (const text of [`{"version":3,"entries":[],"visibility":{}}`, `{"entries":[]}`, "{"]) {
      const kept: Record<string, string> = { [key]: text }
      keptIn(kept)
      expect(readConversation(key)).toEqual(emptyConversation)
      expect(kept).toEqual({})
      vi.unstubAllGlobals()
    }
  })
})
