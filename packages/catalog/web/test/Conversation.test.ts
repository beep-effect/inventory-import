/**
 * Who answered the assistant's last request decides whether the screen says what the rules read: told by the case
 * the answer carries, never by the name the line shows, so a model whose id is "Rules" is still read as a model.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import { onTestFinished, vi } from "vitest"

import { HideChange } from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import { answeredByLine } from "@inventory/catalog-web/Assistant/AnsweredBy.rules"
import { Entry, answererName, lastAnsweredByRules, readConversation } from "@inventory/catalog-web/Conversation"
import { StorageTwin } from "@inventory/ui/StorageTwin"

import { Patch } from "../src/Assistant/values/Patch.value.ts"

const entry = (answeredBy: AnsweredBy | null): Entry =>
  Entry.make({
    id: "ask-1",
    prompt: "only Box",
    outcome: "applied",
    answeredBy: O.fromNullOr(answeredBy),
    note: O.none(),
    reason: O.none(),
    applied: [],
    undone: false
  })

const rules = AnsweredBy.cases.Rules.make({ reason: "No AI key is set up." })
const namedRules = AnsweredBy.cases.Model.make({ provider: "openrouter", model: "Rules", fallback: false })
const haiku = AnsweredBy.cases.Model.make({ provider: "openrouter", model: "anthropic/claude-haiku", fallback: false })

describe("who answered the assistant", () => {
  it("reads the rules by the case, and a model named Rules as a model", () => {
    expect(lastAnsweredByRules([entry(rules)])).toBe(true)
    expect(lastAnsweredByRules([entry(namedRules)])).toBe(false)
    expect(lastAnsweredByRules([entry(rules), entry(haiku)])).toBe(false)
    expect(lastAnsweredByRules([entry(haiku), entry(rules)])).toBe(true)
    expect(lastAnsweredByRules([entry(rules), entry(null)])).toBe(false)
    expect(lastAnsweredByRules([])).toBe(false)
  })

  it("names the rules and each model on the line under a request", () => {
    expect(answererName(rules)).toBe("Rules")
    expect(answererName(haiku)).toBe("anthropic/claude-haiku")
    expect(answererName(namedRules)).toBe("Rules")
  })
})

// A conversation kept before who answered became a case (version 1, a name) comes back converted, with its Undo buttons
// and the columns the assistant left, never dropped.
describe("a conversation kept as version 1", () => {
  it("comes back with its entries, who answered as a case, and its columns", () => {
    const kept: Record<string, string> = {}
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
    // As version 1 wrote it: each request with its change, its words and what takes it back, who answered as a name.
    const entry: {
      (note: string): (answeredBy: string) => string
      (answeredBy: string, note: string): string
    } = dual(
      2,
      (answeredBy: string, note: string): string =>
        `{"id":"ask-1","prompt":"hide cost","outcome":"applied","answeredBy":${answeredBy},"note":${note},"reason":null,` +
        `"applied":[{"change":{"kind":"hide","column":"cost"},"label":"Hid Cost","patch":{"visibility":{"cost":true}},` +
        `"removed":false}],"undone":false}`
    )
    const entries = A.join(
      [
        entry(`"Rules"`, `"No AI key is set up."`),
        entry(`"anthropic/claude-haiku"`, "null"),
        entry("null", "null"),
        entry(`"Rules"`, "null")
      ],
      ","
    )
    kept["v1"] = `{"version":1,"entries":[${entries}],"visibility":{"cost":false,"name":true}}`
    const found = readConversation("v1")
    expect(found.version).toBe(2)
    expect(found.visibility).toEqual({ cost: false, name: true })
    expect(A.map(found.entries, (each) => each.answeredBy)).toEqual([
      O.some(AnsweredBy.cases.Rules.make({ reason: "No AI key is set up." })),
      O.some(AnsweredBy.cases.Model.make({ provider: "openrouter", model: "anthropic/claude-haiku", fallback: false })),
      O.none(),
      // Kept with no line under it: the rules, with no reason to say.
      O.some(AnsweredBy.cases.Rules.make({ reason: "" }))
    ])
    // Each comes back with what its Undo reads: the change it made and the column state that takes it back.
    const undo = [
      [HideChange.make({ kind: "hide", column: "cost" }), Patch.make({ visibility: O.some({ cost: true }) })]
    ]
    expect(A.map(found.entries, (each) => A.map(each.applied, (applied) => [applied.change, applied.patch]))).toEqual([
      undo,
      undo,
      undo,
      undo
    ])
    expect(kept["v1"]).toBeDefined()
  })
})

// The line under a result that says which path answered it, for each path.
describe("who answered, in a line", () => {
  it("says the rules with their reason, and a model, fallback or not, with its provider", () => {
    expect(answeredByLine(AnsweredBy.cases.Rules.make({ reason: "No AI key is set up." }))).toBe(
      "Answered by the rules: No AI key is set up."
    )
    expect(
      answeredByLine(AnsweredBy.cases.Model.make({ provider: "openrouter", model: "anthropic/claude", fallback: true }))
    ).toBe("Answered by a fallback model, anthropic/claude through OpenRouter")
    expect(
      answeredByLine(
        AnsweredBy.cases.Model.make({ provider: "openrouter", model: "anthropic/claude", fallback: false })
      )
    ).toBe("Answered by anthropic/claude through OpenRouter")
  })
})
