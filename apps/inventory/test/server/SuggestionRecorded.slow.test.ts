/**
 * A request for suggestions recorded in the catalog's model (catalog-28, access-05), through the real handlers and SQL
 * and the models in memory: once the suggestions and their "AskedForSuggestions" line are stored, the handler sends
 * `RecordSuggestion` to the server Api under the line's id, as the person with the `Suggestions` agent acting for
 * them, so the model records one `SuggestionRecorded` naming both; the same press again proposes nothing and records
 * nothing more. A refusal of the model, or a model Worker that cannot be reached, is logged and loses nothing: the
 * person reads the same answer, and the suggestions and their line stay stored. The refusal and the fault are each
 * made by the test, as the client meets them, on the one call it arms.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import type { SchemaError } from "effect/Schema"
import * as Str from "effect/String"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"
import * as RpcClientError from "effect/rpc/RpcClientError"

import type { RequestRejected } from "@beep/locale/RequestValidation"
import { LiteralKit } from "@beep/schema/LiteralKit"

import type {
  AlreadyImported,
  DecisionsInConfirm,
  DraftBusy,
  ImportNotFound,
  RevisionAhead,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { NotOpen } from "@inventory/catalog-domain/Import/Import.rejection"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import messy from "../../public/samples/items_messy.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { ModelsShape } from "../../src/server/Models.service.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { ModelsInMemory, as, logMark, loggedSince, testAppOn } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { recorded } from "./support/model.ts"
import { upload } from "./support/upload.ts"

/** How the next `RecordSuggestion` is answered instead of by the model: refused `NotOpen`, or not reached. */
const Armed = LiteralKit(["Refused", "Unreached"]).annotate({
  description: "How the next RecordSuggestion is answered instead of by the model"
})
type Armed = typeof Armed.Type

const armed = MutableRef.make<O.Option<Armed>>(O.none())

/** Arms the next `RecordSuggestion` to be answered `how`, once. */
const arm = (how: Armed): Effect.Effect<void> => Effect.sync(() => MutableRef.set(armed, O.some(how)))

/** What an RPC client answers when the Worker it calls cannot be reached. */
const unreached = RpcClientError.RpcClientError.make({
  reason: RpcClientError.RpcClientDefect.make({ message: "Network connection lost.", cause: "unreachable" })
})

/** The in-memory models, but for the one `RecordSuggestion` a test arms, answered as it was armed. */
const ArmedModels = Layer.effect(
  Models,
  Effect.gen(function* () {
    const real = yield* Models
    const catalogServer: ModelsShape["catalogServer"] = Effect.map(real.catalogServer, (client) => ({
      ...client,
      RecordSuggestion: (...args: Parameters<typeof client.RecordSuggestion>) => {
        const now = MutableRef.get(armed)
        MutableRef.set(armed, O.none())
        return O.match(now, {
          onNone: () => client.RecordSuggestion(...args),
          onSome: Armed.match({
            Refused: () => Effect.fail(NotOpen.make({})),
            Unreached: () => Effect.fail(unreached)
          })
        })
      }
    }))
    const usageServer: ModelsShape["usageServer"] = real.usageServer
    const catalogMember: ModelsShape["catalogMember"] = real.catalogMember
    const member: ModelsShape["member"] = real.member
    return Models.of({ usageServer, catalogServer, catalogMember, member })
  })
).pipe(Layer.provide(ModelsInMemory))

/** What a suggestions test may fail with. */
type Failure =
  | SchemaError
  | FileProblem
  | Forbidden
  | NotSignedIn
  | StorageUnavailable
  | UploadNotFound
  | ImportNotFound
  | AlreadyImported
  | DraftBusy
  | RevisionAhead
  | DecisionsInConfirm
  | BadRequestProblem
  | RequestRejected
  | InternalServerErrorProblem
  | CrossSiteRequest
  | HttpClientError

layer(testAppOn(ArmedModels))("a request for suggestions, recorded in the catalog's model", (it) => {
  it.effect(
    "records one SuggestionRecorded naming the person and the Suggestions agent, under the line's id, and once",
    // literal-case: HttpApi group names.
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, TestApiNeeds<"activity" | "imports"> | Models> {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([messy], "items_messy.csv"))
      const staged = yield* upload({ client, table }).pipe(marcus)

      const first = yield* client.imports.suggest({ params: { id: staged.id } }).pipe(marcus)
      expect(first.made).toHaveLength(2)
      const trail = yield* client.activity.recent().pipe(marcus)
      // The request's one audit line, whose id the command was sent under.
      const lines = A.filter(trail, (entry) => entry.action === "AskedForSuggestions")
      const history = yield* recorded({ importId: staged.id, memberId: "mem_marcus" })
      const suggested = A.filter(history, (event) => event.tag === "SuggestionRecorded")
      expect(A.map(suggested, (event) => [event.by, event.agent, event.commandId])).toEqual(
        A.map(lines, (line) => [O.some("mem_marcus"), O.some("Suggestions"), line.id])
      )
      expect(lines).toHaveLength(1)

      // The same press again proposes nothing, so nothing more is recorded.
      const second = yield* client.imports.suggest({ params: { id: staged.id } }).pipe(marcus)
      expect(second.made).toEqual([])
      const after = yield* recorded({ importId: staged.id, memberId: "mem_marcus" })
      expect(A.filter(after, (event) => event.tag === "SuggestionRecorded")).toHaveLength(1)
    })
  )

  it.effect(
    "refused by the model, says what it says today, keeps the suggestions and their line, and logs the disagreement",
    // literal-case: HttpApi group names.
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, TestApiNeeds<"activity" | "imports"> | Models> {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([messy], "refused.csv"))
      const staged = yield* upload({ client, table }).pipe(marcus)
      const mark = yield* logMark
      yield* arm("Refused")
      const answered = yield* client.imports.suggest({ params: { id: staged.id } }).pipe(marcus)
      const logged = yield* loggedSince(mark)
      expect(answered.made).toHaveLength(2)
      const view = yield* client.imports.get({ query: { row: [] }, params: { id: staged.id } }).pipe(marcus)
      expect(view.suggestions).toEqual(answered.suggestions)
      const trail = yield* client.activity.recent().pipe(marcus)
      const asked = A.filter(trail, (line) => line.action === "AskedForSuggestions")
      expect(A.filter(asked, (line) => Str.startsWith("refused.csv:")(line.detail))).toHaveLength(1)
      expect(logged).toContain("The catalog's model and D1 disagree")
      expect(logged).toContain(staged.id)
      const events = yield* recorded({ importId: staged.id, memberId: "mem_marcus" })
      expect(A.filter(events, (event) => event.tag === "SuggestionRecorded")).toEqual([])
    })
  )

  it.effect(
    "with the model's Worker not reached, says what it says today, keeps the suggestions and logs the fault",
    // literal-case: HttpApi group names.
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, TestApiNeeds<"activity" | "imports"> | Models> {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([messy], "unreached.csv"))
      const staged = yield* upload({ client, table }).pipe(marcus)
      const mark = yield* logMark
      yield* arm("Unreached")
      const answered = yield* client.imports.suggest({ params: { id: staged.id } }).pipe(marcus)
      const logged = yield* loggedSince(mark)
      expect(answered.made).toHaveLength(2)
      const view = yield* client.imports.get({ query: { row: [] }, params: { id: staged.id } }).pipe(marcus)
      expect(view.suggestions).toEqual(answered.suggestions)
      expect(logged).toContain("The catalog model's Worker failed")
      expect(logged).toContain("ImportCommands.recordSuggestion")
    })
  )
})
