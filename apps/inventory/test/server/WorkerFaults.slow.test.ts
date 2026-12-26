/**
 * Exercises model Worker failures through the handlers and SQL by failing in-memory RPC calls: before dispatch, or after
 * the model took the press, so only its answer is lost. A press the model took is finished for the person, and Activity
 * says it once. A Take back is sent once more under the same id. Where the model holds nothing of a press whose send
 * failed, nobody can tell whether it is still on its way, so it is never said that nothing was changed.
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
import type * as S from "effect/Schema"
import * as Str from "effect/String"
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
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type {
  AlreadyImported,
  DraftBusy,
  DraftMoved,
  ImportNotFound,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import type { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import type { Activity } from "@inventory/kernel/Activity"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { uncountedSentence } from "@inventory/usage-contract/Allowance/ModelAllowance.port"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { ModelsShape } from "../../src/server/Models.service.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { ModelsInMemory, as, testAppWithOn } from "./support/app.ts"
import { items } from "./support/columns.ts"
import { stage } from "./support/files.ts"
import { itemsWritten } from "./support/model.ts"
import { pressed, takeBackOf } from "./support/press.ts"
import { storedItems } from "./support/stored.ts"
import { trailHolding } from "./support/trail.ts"
import { upload } from "./support/upload.ts"

/**
 * Which call to a model's Worker fails next: the catalog's Confirm or Take back, one of the two the model takes
 * whose answer is lost, or the usage model's count.
 */
const Armed = LiteralKit(["Confirm", "ConfirmAnswer", "TakeBack", "TakeBackAnswer", "Take"]).annotate({
  description: "Which call to a model's Worker fails next"
})
type Armed = typeof Armed.Type

const armed = MutableRef.make<ReadonlyArray<Armed>>([])

/** Arms `calls` to fail, each once and in this order, as they are sent. */
const arm = (...calls: ReadonlyArray<Armed>): Effect.Effect<void> => Effect.sync(() => MutableRef.set(armed, calls))

/** Whether `call` is the next armed; disarms it if so, as each fails once. */
const fires = (call: Armed): boolean => {
  const now = armed.pipe(MutableRef.get, A.head, O.contains(call))
  if (now) MutableRef.update(armed, A.drop(1))
  return now
}

/** What an RPC client answers when the Worker it calls cannot be reached. */
const unreached = RpcClientError.RpcClientError.make({
  reason: RpcClientError.RpcClientDefect.make({ message: "Network connection lost.", cause: "unreachable" })
})

/** The in-memory models, but for the calls a test arms, which fail as a Worker that cannot be reached does. */
const FailingModels = Layer.effect(
  Models,
  Effect.gen(function* () {
    const real = yield* Models
    const catalogServer: ModelsShape["catalogServer"] = Effect.map(real.catalogServer, (client) => ({
      ...client,
      ConfirmImport: (...args: Parameters<typeof client.ConfirmImport>) => {
        if (fires("Confirm")) return Effect.fail(unreached)
        const answer = client.ConfirmImport(...args)
        return fires("ConfirmAnswer") ? Effect.andThen(answer, Effect.fail(unreached)) : answer
      },
      TakeBackImport: (...args: Parameters<typeof client.TakeBackImport>) => {
        if (fires("TakeBack")) return Effect.fail(unreached)
        const answer = client.TakeBackImport(...args)
        return fires("TakeBackAnswer") ? Effect.andThen(answer, Effect.fail(unreached)) : answer
      }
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
    const forgets: ModelsShape["forgets"] = real.forgets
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
      found,
      forgets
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

type TakeBackFailure = Effect.Error<
  | ReturnType<TestClient["imports"]["takeBack"]>
  | ReturnType<TestClient["imports"]["commit"]>
  | ReturnType<TestClient["activity"]["recent"]>
  | ReturnType<typeof upload>
  | ReturnType<typeof stage>
>
// literal-case: HttpApi group names.
type TakeBackNeeds = TestApiNeeds<"activity" | "imports"> | ImportStore | Models

/** The SKUs stored for the organization that begin with `prefix`. */
const storedUnder = Effect.fn("test.workerFaults.storedUnder")(function* (
  prefix: string
): Effect.fn.Return<ReadonlyArray<string>, StorageUnavailable, ImportStore> {
  const stored = yield* storedItems("org_prairie")
  const skus = A.map(stored, (item) => item.sku)
  return A.filter(skus, Str.startsWith(prefix))
})

/**
 * Marcus's import of the clean sample under SKUs that begin with `prefix`, confirmed with its 25 items written. With a
 * press of Take back while faults are armed, what Activity says of its take-back, and the status a read answers.
 */
const importInForce = Effect.fn("test.workerFaults.importInForce")(function* (prefix: string): Effect.fn.Return<
  {
    readonly pressedUnder: (
      ...faults: ReadonlyArray<Armed>
    ) => Effect.Effect<ImportView, TakeBackFailure, TakeBackNeeds>
    readonly saidOfIt: Effect.Effect<ReadonlyArray<Activity>, TakeBackFailure, TakeBackNeeds>
    readonly standsAs: Effect.Effect<string, TakeBackFailure, TakeBackNeeds>
  },
  TakeBackFailure,
  TakeBackNeeds
> {
  const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
  const marcus = as("mem_marcus")
  const fileName = `${prefix}kept.csv`
  const file = new File([Str.replace(/^[A-Z]{3}-/gm, prefix)(clean)], fileName)
  const staged = yield* upload({ client, table: yield* stage(file) }).pipe(marcus)
  const params = { id: staged.id }
  const confirmed = yield* client.imports.commit({ params, payload: ConfirmRequest.make(pressed(staged)) }).pipe(marcus)
  yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
  const before = yield* storedUnder(prefix)
  expect(before.length).toBe(25)
  const pressedUnder = Effect.fnUntraced(function* (
    ...faults: ReadonlyArray<Armed>
  ): Effect.fn.Return<ImportView, TakeBackFailure, TakeBackNeeds> {
    yield* arm(...faults)
    return yield* client.imports.takeBack({ params, payload: takeBackOf(confirmed) }).pipe(marcus)
  })
  const ofIt = (line: Activity) =>
    A.contains(["TookBackAnImport", "FinishedACutOffTakeBack", "TakeBackFailed"], line.action) &&
    Str.includes(fileName)(line.detail)
  const saidOfIt = client.activity.recent().pipe(marcus, Effect.map(A.filter(ofIt)))
  const standsAs = client.imports.get({ query: { row: [] }, params }).pipe(
    marcus,
    Effect.map((view) => view.status)
  )
  return { pressedUnder, saidOfIt, standsAs }
})

/**
 * Marcus's press of Take back while `fault` is armed is answered with the import taken back: its items are gone, and
 * Activity says it once, as any take-back.
 */
const expectTakenBackOver = Effect.fn("test.workerFaults.expectTakenBackOver")(function* ({
  fault,
  prefix
}: {
  readonly fault: Armed
  readonly prefix: string
}): Effect.fn.Return<void, TakeBackFailure, TakeBackNeeds> {
  const inForce = yield* importInForce(prefix)
  const answered = yield* inForce.pressedUnder(fault)
  // The fault was met, not passed by.
  expect(MutableRef.get(armed)).toEqual([])
  expect(answered.status).toBe("TakenBack")
  const left = yield* storedUnder(prefix)
  expect(left).toEqual([])
  const trail = yield* trailHolding({ read: inForce.saidOfIt, holds: A.isReadonlyArrayNonEmpty })
  expect(A.map(trail, (line) => [line.action, line.actorName])).toEqual([["TookBackAnImport", "Marcus Oyelaran"]])
})

layer(testAppWithOn({ ai: sorting.layer, around: O.none(), models: FailingModels }))(
  "a model's Worker failing under the person's work",
  (it) => {
    it.effect(
      "a Confirm whose send fails is refused as a read, writes nothing, and Activity does not say that it failed",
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
        | DraftMoved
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
        const payload = ConfirmRequest.make(pressed(staged))
        yield* arm("Confirm")
        const refused = yield* client.imports.commit({ params, payload }).pipe(marcus, Effect.exit)
        expect(Exit.findErrorOption(refused)).toEqual(O.some(StorageUnavailable.make({ during: "Read" })))
        const trail = yield* client.activity.recent().pipe(marcus)
        expect(A.filter(trail, (line) => line.action === "ImportFailed")).toEqual([])
        const items = yield* storedItems("org_prairie")
        const still = yield* client.imports.get({ query: { row: [] }, params }).pipe(marcus)
        expect([items.length, still.status]).toEqual([0, "Open"])
        // Pressed again with the Worker back, it imports: the failed press held nothing back.
        const confirmed = yield* client.imports.commit({ params, payload }).pipe(marcus)
        expect(confirmed.status).toBe("Imported")
      })
    )

    // decision: 2026-12-25-a-press-the-app-accepted-is-finished-for-the-person
    it.effect(
      "a Confirm the model took whose answer was lost is answered as the import it made, and said once",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, TakeBackFailure, TakeBackNeeds> {
        const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
        const marcus = as("mem_marcus")
        const file = new File([Str.replace(/^[A-Z]{3}-/gm, "CNF-")(clean)], "landed.csv")
        const staged = yield* upload({ client, table: yield* stage(file) }).pipe(marcus)
        yield* arm("ConfirmAnswer")
        const answered = yield* client.imports
          .commit({ params: { id: staged.id }, payload: ConfirmRequest.make(pressed(staged)) })
          .pipe(marcus)
        // The fault was met, not passed by.
        expect(MutableRef.get(armed)).toEqual([])
        expect(answered.status).toBe("Imported")
        yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
        const written = yield* storedUnder("CNF-")
        expect(written).toHaveLength(25)
        const ofIt = (line: Activity) =>
          A.contains(["ImportedItems", "ImportFailed"], line.action) && Str.includes("landed.csv")(line.detail)
        const trail = yield* trailHolding({ read: client.activity.recent().pipe(marcus), holds: A.some(ofIt) })
        expect(A.map(A.filter(trail, ofIt), (line) => [line.action, line.actorName])).toEqual([
          ["ImportedItems", "Marcus Oyelaran"]
        ])
      })
    )

    it.effect("a Take back whose send never reached the model is sent again, and taken back", () =>
      expectTakenBackOver({ fault: "TakeBack", prefix: "SND-" })
    )

    it.effect(
      "a Take back the model took whose answer was lost is sent again, and finished from the first receipt",
      () => expectTakenBackOver({ fault: "TakeBackAnswer", prefix: "ANS-" })
    )

    it.effect(
      "a Take back whose sends both fail is refused as a read, and Activity does not say that nothing was changed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, TakeBackFailure, TakeBackNeeds> {
        const inForce = yield* importInForce("TWO-")
        const refused = yield* inForce.pressedUnder("TakeBack", "TakeBack").pipe(Effect.exit)
        expect(MutableRef.get(armed)).toEqual([])
        expect(Exit.findErrorOption(refused)).toEqual(O.some(StorageUnavailable.make({ during: "Read" })))
        const said = yield* inForce.saidOfIt
        expect(said).toEqual([])
        const kept = yield* storedUnder("TWO-")
        const status = yield* inForce.standsAs
        expect([kept.length, status]).toEqual([25, "Imported"])
        // Pressed again with the Worker back, it is taken back: the failed press held nothing back.
        const answered = yield* inForce.pressedUnder()
        expect(answered.status).toBe("TakenBack")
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
