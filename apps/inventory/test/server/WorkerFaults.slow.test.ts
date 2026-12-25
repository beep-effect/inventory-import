/**
 * Exercises model Worker failures through the handlers and SQL by failing one in-memory RPC call before dispatch.
 * Confirm and Take back must report that nothing was saved and retain the corresponding failure record.
 * If the usage Worker cannot count a call, the table assistant is answered by the rules, with the sentence that says so.
 *
 * **Details**
 *
 * decision: 2026-12-01-the-model-workers-faults-are-the-records-not-reached
 * decision: 2026-12-01-when-the-ai-calls-cannot-be-counted-the-rules-answer
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"
import * as RpcClientError from "effect/rpc/RpcClientError"

import type { RequestRejected } from "@beep/locale/RequestValidation"
import { ModelPolicy } from "@beep/openrouter/OpenRouterConfig"
import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { ViewRequest } from "@inventory/catalog-contract/Assistant/View.payload"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type {
  AcceptsTakenBack,
  AlreadyImported,
  DecisionsInConfirm,
  DraftBusy,
  DraftMoved,
  ImportNotFound,
  RevisionAhead,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import type { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { uncountedSentence } from "@inventory/usage-contract/Allowance/ModelAllowance.port"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { ModelsShape } from "../../src/server/Models.service.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { ModelsInMemory, as, testAppWithOn } from "./support/app.ts"
import { items } from "./support/columns.ts"
import { stage } from "./support/files.ts"
import { itemsWritten } from "./support/model.ts"
import { pressed, takeBackOf } from "./support/press.ts"
import { storedItems } from "./support/stored.ts"
import { upload } from "./support/upload.ts"

/** Which call to a model's Worker fails next: the catalog's Confirm or Take back, or the usage model's count. */
const Armed = LiteralKit(["Confirm", "TakeBack", "Take"]).annotate({
  description: "Which call to a model's Worker fails next"
})
type Armed = typeof Armed.Type

const armed = MutableRef.make<O.Option<Armed>>(O.none())

/** Arms `call` to fail once, the next time it is sent. */
const arm = (call: Armed): Effect.Effect<void> => Effect.sync(() => MutableRef.set(armed, O.some(call)))

/** Whether `call` is armed; disarms it if so, as each fails once. */
const fires = (call: Armed): boolean => {
  const now = armed.pipe(MutableRef.get, O.contains(call))
  if (now) MutableRef.set(armed, O.none())
  return now
}

/** What an RPC client answers when the Worker it calls cannot be reached. */
const unreached = RpcClientError.RpcClientError.make({
  reason: RpcClientError.RpcClientDefect.make({ message: "Network connection lost.", cause: "unreachable" })
})

/** The in-memory models, but for the one call a test arms, which fails as a Worker that cannot be reached does. */
const FailingModels = Layer.effect(
  Models,
  Effect.gen(function* () {
    const real = yield* Models
    const catalogServer: ModelsShape["catalogServer"] = Effect.map(real.catalogServer, (client) => ({
      ...client,
      ConfirmImport: (...args: Parameters<typeof client.ConfirmImport>) =>
        fires("Confirm") ? Effect.fail(unreached) : client.ConfirmImport(...args),
      TakeBackImport: (...args: Parameters<typeof client.TakeBackImport>) =>
        fires("TakeBack") ? Effect.fail(unreached) : client.TakeBackImport(...args)
    }))
    const assistant: ModelsShape["assistant"] = real.assistant
    const usageServer: ModelsShape["usageServer"] = Effect.map(real.usageServer, (client) => ({
      ...client,
      TakeCall: (...args: Parameters<typeof client.TakeCall>) =>
        fires("Take") ? Effect.fail(unreached) : client.TakeCall(...args)
    }))
    const catalogMcp: ModelsShape["catalogMcp"] = real.catalogMcp
    const catalogMember: ModelsShape["catalogMember"] = real.catalogMember
    const member: ModelsShape["member"] = real.member
    const accessServer: ModelsShape["accessServer"] = real.accessServer
    const accessMember: ModelsShape["accessMember"] = real.accessMember
    const knowledgeServer: ModelsShape["knowledgeServer"] = real.knowledgeServer
    const knowledgeMember: ModelsShape["knowledgeMember"] = real.knowledgeMember
    const removeOrganization: ModelsShape["removeOrganization"] = real.removeOrganization
    const found: ModelsShape["found"] = real.found
    return Models.of({
      assistant,
      usageServer,
      catalogServer,
      catalogMember,
      catalogMcp,
      member,
      accessServer,
      accessMember,
      knowledgeServer,
      knowledgeMember,
      removeOrganization,
      found
    })
  })
).pipe(Layer.provide(ModelsInMemory))

/** A model that answers the table assistant, so the assistant asks the usage model for a call first. */
const sorting = OpenRouterTest.scripted(
  [{ text: '{"changes":[{"kind":"Sort","column":"name","direction":"Asc"}],"cannot":""}', modelId: O.none() }],
  {
    model: ModelId.make("scripted/model"),
    fallbackModels: [],
    policy: ModelPolicy.default
  }
)

/** Who answered a request for a view, whether it changed the view or was refused. */
const answeredBy = (answer: { readonly answeredBy: AnsweredBy }): AnsweredBy => answer.answeredBy

layer(testAppWithOn({ ai: sorting.layer, around: O.none(), models: FailingModels }))(
  "a model's Worker failing under the person's work",
  (it) => {
    it.effect(
      "a Confirm whose send fails is refused as nothing saved and leaves 'ImportFailed'",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | S.SchemaError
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
        | DraftMoved
        | AcceptsTakenBack
        | BadRequestProblem
        | RequestRejected
        | InternalServerErrorProblem
        | CrossSiteRequest
        | HttpClientError
        | StorageUnavailable,
        // literal-case: HttpApi group names.
        TestApiNeeds<"activity" | "imports"> | ImportStore
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
        const marcus = as("mem_marcus")
        const staged = yield* upload({ client, table: yield* stage(new File([clean], "unreached.csv")) }).pipe(marcus)
        const params = { id: staged.id }
        const payload = ConfirmRequest.make({
          ...pressed(staged),
          revision: staged.revision,
          madeOn: {},
          set: {},
          clear: []
        })
        yield* arm("Confirm")
        const refused = yield* client.imports.commit({ params, payload }).pipe(marcus, Effect.exit)
        expect(Exit.findErrorOption(refused)).toEqual(O.some(StorageUnavailable.make({ during: "Write" })))
        const trail = yield* client.activity.recent().pipe(marcus)
        const failed = A.filter(trail, (line) => line.action === "ImportFailed")
        expect(A.map(failed, (line) => [line.detail, line.actorName])).toEqual([["unreached.csv", "Marcus Oyelaran"]])
        const items = yield* storedItems("org_prairie")
        const still = yield* client.imports.get({ query: { row: [] }, params }).pipe(marcus)
        expect([items.length, still.status]).toEqual([0, "Open"])
        // Pressed again with the Worker back, it imports: the failed press held nothing back.
        const confirmed = yield* client.imports.commit({ params, payload }).pipe(marcus)
        expect(confirmed.status).toBe("Imported")
      })
    )

    it.effect(
      "a Take back whose send fails is refused as nothing saved and leaves 'TakeBackFailed'",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | S.SchemaError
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
        | DraftMoved
        | AcceptsTakenBack
        | BadRequestProblem
        | RequestRejected
        | InternalServerErrorProblem
        | CrossSiteRequest
        | HttpClientError
        | StorageUnavailable,
        // literal-case: HttpApi group names.
        TestApiNeeds<"activity" | "imports"> | ImportStore | Models
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
        const marcus = as("mem_marcus")
        const staged = yield* upload({ client, table: yield* stage(new File([clean], "kept.csv")) }).pipe(marcus)
        const params = { id: staged.id }
        const payload = ConfirmRequest.make({
          ...pressed(staged),
          revision: staged.revision,
          madeOn: {},
          set: {},
          clear: []
        })
        const confirmed = yield* client.imports.commit({ params, payload }).pipe(marcus)
        yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
        const itemsBefore = yield* storedItems("org_prairie")
        yield* arm("TakeBack")
        const refused = yield* client.imports
          .takeBack({ params, payload: takeBackOf(confirmed) })
          .pipe(marcus, Effect.exit)
        expect(Exit.findErrorOption(refused)).toEqual(O.some(StorageUnavailable.make({ during: "Write" })))
        const trail = yield* client.activity.recent().pipe(marcus)
        const failed = A.filter(trail, (line) => line.action === "TakeBackFailed")
        expect(A.map(failed, (line) => [line.detail, line.actorName])).toEqual([["kept.csv", "Marcus Oyelaran"]])
        expect(A.filter(trail, (line) => line.action === "TookBackAnImport").length).toBe(0)
        const itemsAfter = yield* storedItems("org_prairie")
        const still = yield* client.imports.get({ query: { row: [] }, params }).pipe(marcus)
        expect([itemsAfter.length, still.status]).toEqual([itemsBefore.length, "Imported"])
      })
    )

    it.effect(
      "the table assistant, when the calls cannot be counted, is answered by the rules with the sentence that says so",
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
        const ask = client.assistant
          .view({
            payload: ViewRequest.make({ prompt: "sort by name", table: "Items", columns: items, searchable: false })
          })
          .pipe(as("mem_marcus"))
        yield* arm("Take")
        const uncounted = yield* ask
        expect(Result.match(uncounted, { onSuccess: answeredBy, onFailure: answeredBy })).toEqual(
          AnsweredBy.cases.Rules.make({ reason: uncountedSentence })
        )
        expect(uncountedSentence).toBe(
          "The AI calls could not be counted just now, so the model was not asked. Try again in a moment."
        )
        // Counted again, the model is asked.
        const counted = yield* ask
        expect(AnsweredBy.guards.Model(Result.match(counted, { onSuccess: answeredBy, onFailure: answeredBy }))).toBe(
          true
        )
      })
    )
  }
)
