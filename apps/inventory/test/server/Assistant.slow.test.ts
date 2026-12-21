/**
 * The table assistant through the real handlers and SQL: the rules with no key, and a scripted model standing where a
 * real one would be. The claims under test are the screen's: who answered is said, an answer naming anything the table
 * does not have is refused whole, and a model's answer leaves one audit line that only its own organization sees.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertDefined, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"
import * as TestClock from "effect/testing/TestClock"

import type { RequestRejected } from "@beep/locale/RequestValidation"
import { ModelPolicy } from "@beep/openrouter/OpenRouterConfig"
import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"
import { UnknownValue } from "@beep/schema/Wire"

import { ViewRequest } from "@inventory/catalog-contract/Assistant/View.payload"
import type { ViewAnswer, ViewRefusal } from "@inventory/catalog-contract/Assistant/View.read"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import { usedUpSentence } from "@inventory/catalog-domain/Assistant/Assistant.handler"
import type { CrossSiteRequest, NotSignedIn } from "@inventory/kernel/AccessError"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { usedUpWords } from "@inventory/usage-contract/Allowance/ModelAllowance.port"
import { dailyModelCalls } from "@inventory/usage-contract/Allowance/ModelCall.payload"

import { Api } from "../../src/api/v1/Api.contract.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { TypedApp as TestApp, as, testAppWith } from "./support/app.ts"
import { items } from "./support/columns.ts"

// A request as a client sends it, words and all: what the server refuses is the server's to refuse.
const request = (prompt: string) => ({
  payload: ViewRequest.make({ prompt, table: "Items", columns: items, searchable: false })
})
// A request the schema refuses (no words), sent anyway to see the server's 400: checks are off for it alone.
const refusedRequest = (prompt: string) => ({
  payload: ViewRequest.make({ prompt, table: "Items", columns: items, searchable: false }, { disableChecks: true })
})
/** Who read a request, in a word: the rules or a model. */
const who = (answer: { readonly answeredBy: AnsweredBy }): "Rules" | "Model" =>
  AnsweredBy.match(answer.answeredBy, { Rules: () => "Rules" as const, Model: () => "Model" as const })
/** The model that read it, when one did. */
const modelOf = (answer: { readonly answeredBy: AnsweredBy }): string | null =>
  AnsweredBy.match(answer.answeredBy, { Model: (model) => model.model, Rules: () => null })

layer(TestApp)("the table assistant with no AI key", (it) => {
  it.effect(
    "the rules answer the plain cases, say that they did, and write nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | S.SchemaError
      | NotSignedIn
      | StorageUnavailable
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "assistant">
    > {
      const client = yield* HttpApiTest.groups(Api, ["assistant", "activity"])
      const read = yield* client.assistant.view(request("Sort by name descending and only Box")).pipe(as("mem_priya"))
      assertTrue(Result.isSuccess(read), "expected readValue to be present")
      const readValue = read.success

      // Who answered is the contract's one value: the rules, with the reason no model did.
      expect(readValue.answeredBy).toEqual(
        AnsweredBy.cases.Rules.make({ reason: "No AI key is set, so the rules answered." })
      )
      expect(readValue.note).toEqual(O.none())
      expect(readValue.changes).toEqual([
        { kind: "Sort", column: "name", direction: "Desc" },
        { kind: "Filter", column: "unit", operator: "inArray", values: ["Box"] }
      ])

      const refused = yield* client.assistant.view(request("show items we count with no vendor")).pipe(as("mem_priya"))
      assertTrue(Result.isFailure(refused), "expected refusedValue to be present")
      const refusedValue = refused.failure

      expect(refusedValue.reason).toContain("The rules could not read “show items we count with no vendor”.")

      const trail = yield* client.activity.recent().pipe(as("mem_marcus"))
      expect(A.filter(trail, (row) => row.action === "AskedForAView")).toEqual([])
    })
  )

  it.effect(
    "a request with no words is a 400 that says what to give",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Result.Result<ViewAnswer, ViewRefusal>,
      TestApiNeeds<"assistant">
    > {
      const client = yield* HttpApiTest.groups(Api, ["assistant"])
      const failed = yield* client.assistant.view(refusedRequest("   ")).pipe(as("mem_priya"), Effect.flip)
      expect(String(failed)).not.toBe("")
    })
  )
})

// AI turned off (AI_ENABLED=false), with a key or not: the rules answer and say AI is off, never that a key is missing.
layer(testAppWith(OpenRouterTest.off("Disabled", ModelId.make("test/model"))))(
  "the table assistant with AI turned off",
  (it) => {
    it.effect(
      "the rules answer and say AI is turned off, not that a key is missing",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | S.SchemaError
        | NotSignedIn
        | StorageUnavailable
        | BadRequestProblem
        | RequestRejected
        | InternalServerErrorProblem
        | CrossSiteRequest
        | HttpClientError,
        TestApiNeeds<"assistant">
      > {
        const client = yield* HttpApiTest.groups(Api, ["assistant"])
        const read = yield* client.assistant.view(request("Sort by name descending and only Box")).pipe(as("mem_priya"))
        assertSuccess(
          Result.map(read, (answer) => answer.answeredBy),
          AnsweredBy.cases.Rules.make({ reason: "AI is turned off, so the rules answered." })
        )
      })
    )
  }
)

const answering = (reply: unknown) =>
  Layer.unwrap(
    Effect.gen(function* () {
      const text = yield* UnknownValue.FromJson.encodeEffect(reply)
      return OpenRouterTest.scripted([{ text, modelId: O.none() }], {
        model: ModelId.make("scripted/model"),
        fallbackModels: [],
        policy: ModelPolicy.default
      }).layer
    })
  )

layer(
  testAppWith(
    answering({
      changes: [{ kind: "Filter", column: "counted", operator: "eq", values: ["true"] }],
      cannot: "This table has no vendor column, so items with no vendor could not be picked out."
    })
  )
)("the table assistant with a model", (it) => {
  it.effect(
    "the model's answer is checked, names the model and what it could not do, and is audited per organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | S.SchemaError
      | NotSignedIn
      | StorageUnavailable
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "assistant">
    > {
      const client = yield* HttpApiTest.groups(Api, ["assistant", "activity"])
      const read = yield* client.assistant.view(request("show items we count with no vendor")).pipe(as("mem_priya"))
      assertTrue(Result.isSuccess(read), "expected readValue to be present")
      const readValue = read.success

      expect(modelOf(readValue)).toBe("scripted/model")
      expect(readValue.note).toEqual(
        O.some("This table has no vendor column, so items with no vendor could not be picked out.")
      )
      expect(readValue.changes).toEqual([{ kind: "Filter", column: "counted", operator: "eq", values: ["true"] }])

      const trail = yield* client.activity.recent().pipe(as("mem_marcus"))
      const lines = A.filter(trail, (row) => row.action === "AskedForAView")
      expect(A.map(lines, (row) => [row.detail, row.agent])).toEqual([
        ["Items: 1 change to the view, answered by scripted/model", O.some("Table assistant")]
      ])
      // The person's words are not in the trail.
      const line = lines[0]
      assertDefined(line)
      expect(line.detail).not.toContain("vendor")
      // Another organization's trail never shows it.
      const elsewhere = yield* client.activity.recent().pipe(as("mem_tom"))
      expect(A.filter(elsewhere, (row) => row.action === "AskedForAView")).toEqual([])
    })
  )
})

layer(
  testAppWith(
    answering({ changes: [{ kind: "Filter", column: "vendor", operator: "isEmpty", values: [] }], cannot: "" })
  )
)("the table assistant with a model that names a column the table does not have", (it) => {
  it.effect(
    "the answer is refused whole, with a sentence and the model's name",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | S.SchemaError
      | NotSignedIn
      | StorageUnavailable
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      TestApiNeeds<"assistant">
    > {
      const client = yield* HttpApiTest.groups(Api, ["assistant"])
      const read = yield* client.assistant.view(request("items with no vendor")).pipe(as("mem_priya"))
      assertTrue(Result.isFailure(read), "expected readValue to be present")
      const readValue = read.failure

      expect(readValue).toMatchObject({
        reason: "The answer named a column this table does not have (“vendor”), so nothing was changed.",
        note: O.none()
      })
      expect(modelOf(readValue)).toBe("scripted/model")
    })
  )
})

// The Items table has a search box: the request says so, and a search change is then allowed, from the rules or a
// model. A table that says it has none still refuses one.
const searchable = (prompt: string) => ({
  payload: ViewRequest.make(Struct.assign(request(prompt).payload, { searchable: true }))
})

layer(TestApp)("the table assistant filling a table's search box, with no AI key", (it) => {
  it.effect(
    "the rules put the words after find into the search box, and only where there is one",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | S.SchemaError
      | NotSignedIn
      | StorageUnavailable
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      TestApiNeeds<"assistant">
    > {
      const client = yield* HttpApiTest.groups(Api, ["assistant"])
      const read = yield* client.assistant.view(searchable("find the steel brackets")).pipe(as("mem_priya"))
      assertTrue(Result.isSuccess(read), "expected readValue to be present")
      const readValue = read.success
      expect([who(readValue), readValue.changes]).toEqual(["Rules", [{ kind: "Search", text: "steel brackets" }]])
      const none = yield* client.assistant.view(request("find the steel brackets")).pipe(as("mem_priya"))
      assertTrue(Result.isFailure(none), "expected noneValue to be present")
      const noneValue = none.failure
      expect(noneValue.reason).toContain("This table has no search box")
    })
  )
})

layer(testAppWith(answering({ changes: [{ kind: "Search", text: "  steel bracket  " }], cannot: "" })))(
  "the table assistant with a model that fills the search box",
  (it) => {
    it.effect(
      "the model's search is checked, trimmed and named as the model's",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | S.SchemaError
        | NotSignedIn
        | StorageUnavailable
        | BadRequestProblem
        | RequestRejected
        | InternalServerErrorProblem
        | CrossSiteRequest
        | HttpClientError,
        TestApiNeeds<"assistant">
      > {
        const client = yield* HttpApiTest.groups(Api, ["assistant"])
        const read = yield* client.assistant.view(searchable("show me the steel brackets")).pipe(as("mem_priya"))
        assertTrue(Result.isSuccess(read), "expected readValue to be present")
        const readValue = read.success
        expect([who(readValue), modelOf(readValue), readValue.changes]).toEqual([
          "Model",
          "scripted/model",
          [{ kind: "Search", text: "steel bracket" }]
        ])
        const none = yield* client.assistant.view(request("show me the steel brackets")).pipe(as("mem_priya"))
        assertTrue(Result.isFailure(none), "expected noneValue to be present")
        const noneValue = none.failure
        expect([who(noneValue), noneValue.reason]).toEqual([
          "Model",
          "This table has no search box; ask for a filter on a column instead, so nothing was changed."
        ])
      })
    )
  }
)

// The assistant draws on the organization's one daily allowance of model calls (`dailyModelCalls`), the same one a
// request for suggestions takes from, counted by the Usage model (in memory here, as under `bun run dev`). Once it is
// used up the rules answer and say so, and the check is refused, until midnight UTC. The clock is the test clock: it
// starts at midnight UTC, and the next day comes without waiting for one.
const withLookups = OpenRouterTest.scripted(
  [
    { parts: [{ type: "tool-call", id: "first", name: "CatalogMemberApi_ItemFacets_ask", params: { input: {} } }] },
    {
      parts: [
        {
          type: "tool-call",
          id: "second",
          name: "CatalogMemberApi_ItemsPage_ask",
          params: {
            input: {
              page: 1,
              perPage: 1,
              sorting: [],
              filters: [],
              joinOperator: "and",
              search: ""
            }
          }
        }
      ]
    },
    { text: '{"changes":[{"kind":"Sort","column":"name","direction":"Asc"}],"cannot":""}', modelId: O.none() }
  ],
  { model: ModelId.make("scripted/model"), fallbackModels: [], policy: ModelPolicy.default }
)

layer(testAppWith(withLookups.layer))("the table assistant and the day's allowance of model calls", (it) => {
  it.effect(
    "takes a call from the shared allowance, then answers by the rules and says why, until midnight UTC",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | S.SchemaError
      | NotSignedIn
      | StorageUnavailable
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      TestApiNeeds<"assistant">
    > {
      const client = yield* HttpApiTest.groups(Api, ["assistant"])
      const ask = client.assistant.view(request("sort by name")).pipe(as("mem_priya"))
      const answers = yield* Effect.forEach(A.range(1, dailyModelCalls + 1), () => ask, { concurrency: 1 })
      const by = A.map(answers, (answer) => Result.match(answer, { onSuccess: who, onFailure: who }))
      expect(A.filter(by, (who) => who === "Model").length).toBe(dailyModelCalls)
      expect(withLookups.calls()).toBe(dailyModelCalls + 2)
      const lastOption = A.last(answers)
      assertTrue(O.isSome(lastOption), "expected last to be present")
      const last = lastOption.value
      assertTrue(Result.isSuccess(last), "expected lastValue to be present")
      const lastValue = last.success
      expect(lastValue.answeredBy).toEqual(AnsweredBy.cases.Rules.make({ reason: usedUpSentence(usedUpWords) }))
      // The rules still do the work: the same sort, read from the words.
      expect(lastValue.changes).toEqual([{ kind: "Sort", column: "name", direction: "Asc" }])
      // Another organization has its own allowance.
      const elsewhere = yield* client.assistant.view(request("sort by name")).pipe(as("mem_tom"))
      assertTrue(Result.isSuccess(elsewhere), "expected elsewhereValue to be present")
      const elsewhereValue = elsewhere.success
      expect(who(elsewhereValue)).toBe("Model")
      yield* TestClock.adjust("25 hours")
      const later = yield* ask
      assertTrue(Result.isSuccess(later), "expected laterValue to be present")
      const laterValue = later.success
      expect(who(laterValue)).toBe("Model")
    })
  )
})

// The provider repeats its last reply forever. The third step must have no tools and fail closed.
const neverFinishes = OpenRouterTest.scripted(
  [{ parts: [{ type: "tool-call", id: "again", name: "CatalogMemberApi_ItemFacets_ask", params: { input: {} } }] }],
  { model: ModelId.make("scripted/model"), fallbackModels: [], policy: ModelPolicy.default }
)
layer(testAppWith(neverFinishes.layer))("the assistant's tool limit", (it) => {
  it.effect(
    "falls back to the rules when the provider keeps asking for another read",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | S.SchemaError
      | NotSignedIn
      | StorageUnavailable
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      TestApiNeeds<"assistant">
    > {
      const client = yield* HttpApiTest.groups(Api, ["assistant"])
      const read = yield* client.assistant.view(request("sort by name")).pipe(as("mem_priya"))
      assertSuccess(Result.map(read, who), "Rules")
      expect(neverFinishes.calls()).toBe(3)
    })
  )
})
