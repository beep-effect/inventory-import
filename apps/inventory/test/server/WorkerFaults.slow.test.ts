/**
 * The models' Workers failing under the person's work, through the real handlers and SQL (decisions of 2026-12-01,
 * "the model Worker's faults are the records not reached" and "when the AI calls cannot be counted, the rules
 * answer"): a Confirm or a Take back whose send to the catalog model's Worker fails is refused as nothing saved, and
 * leaves its "Import failed, nothing was written" or "Take-back failed, nothing was changed" line; the check that the
 * key works, when the usage model's Worker cannot count the call, is refused with the sentence that says so. Each
 * Worker fails as an RPC client does when the Worker cannot be reached: the models are the in-memory ones, with the one
 * call the test arms failing before it is sent.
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
import * as S from "effect/Schema"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"
import * as RpcClientError from "effect/rpc/RpcClientError"

import { ModelPolicy } from "@beep/openrouter/OpenRouterConfig"
import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"
import { LiteralKit } from "@beep/schema/LiteralKit"

import type { AiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type {
  AcceptsTakenBack,
  AlreadyImported,
  DraftBusy,
  DraftMoved,
  ImportNotFound,
  RevisionAhead,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import type { RequestRejected } from "@inventory/kernel/RequestValidation"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import type { ModelCallsUsedUp } from "@inventory/usage-contract/Allowance/ModelAllowance.port"
import { ModelCallsUncounted, uncountedSentence } from "@inventory/usage-contract/Allowance/ModelAllowance.port"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { ModelsShape } from "../../src/server/Models.service.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { ModelsInMemory, as, testAppWithOn } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { pressed, takeBackOf } from "./support/press.ts"
import { upload } from "./support/upload.ts"

/** Which call to a model's Worker fails next: the catalog's Confirm or Take back, or the usage model's count. */
const Armed = LiteralKit(["confirm", "takeBack", "take"]).annotate({
  description: "Which call to a model's Worker fails next"
})
type Armed = typeof Armed.Type

const armed = MutableRef.make<O.Option<Armed>>(O.none())

/** Arms `call` to fail once, the next time it is sent. */
const arm = (call: Armed): Effect.Effect<void> => Effect.sync(() => MutableRef.set(armed, O.some(call)))

/** Whether `call` is armed; disarms it if so, as each fails once. */
const fires = (call: Armed): boolean => {
  const now = O.contains(MutableRef.get(armed), call)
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
        fires("confirm") ? Effect.fail(unreached) : client.ConfirmImport(...args),
      TakeBackImport: (...args: Parameters<typeof client.TakeBackImport>) =>
        fires("takeBack") ? Effect.fail(unreached) : client.TakeBackImport(...args)
    }))
    const usageServer: ModelsShape["usageServer"] = Effect.map(real.usageServer, (client) => ({
      ...client,
      TakeCall: (...args: Parameters<typeof client.TakeCall>) =>
        fires("take") ? Effect.fail(unreached) : client.TakeCall(...args)
    }))
    const catalogMember: ModelsShape["catalogMember"] = real.catalogMember
    const member: ModelsShape["member"] = real.member
    return Models.of({ usageServer, catalogServer, catalogMember, member })
  })
).pipe(Layer.provide(ModelsInMemory))

/** A model that answers the key's check, so the check asks the usage model for a call first. */
const greeting = OpenRouterTest.scripted([{ text: '{"greeting":"Hello there, how are you"}', modelId: O.none() }], {
  model: ModelId.make("scripted/model"),
  fallbackModels: [],
  policy: ModelPolicy.default
})

layer(testAppWithOn({ ai: greeting.layer, models: FailingModels }))(
  "a model's Worker failing under the person's work",
  (it) => {
    it.effect(
      "a Confirm whose send fails is refused as nothing saved and leaves 'Import failed, nothing was written'",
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
        | DraftMoved
        | AcceptsTakenBack
        | BadRequestProblem
        | RequestRejected
        | InternalServerErrorProblem
        | CrossSiteRequest
        | HttpClientError,
        TestApiNeeds<"activity" | "imports" | "items">
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports", "items", "activity"])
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
        yield* arm("confirm")
        const refused = yield* client.imports.commit({ params, payload }).pipe(marcus, Effect.exit)
        expect(Exit.findErrorOption(refused)).toEqual(O.some(StorageUnavailable.make({ during: "write" })))
        const trail = yield* client.activity.recent().pipe(marcus)
        const failed = A.filter(trail, (line) => line.action === "Import failed, nothing was written")
        expect(A.map(failed, (line) => [line.detail, line.actorName])).toEqual([["unreached.csv", "Marcus Oyelaran"]])
        const items = yield* client.items.list().pipe(marcus)
        const still = yield* client.imports.get({ query: { row: [] }, params }).pipe(marcus)
        expect([items.length, still.status]).toEqual([0, "open"])
        // Pressed again with the Worker back, it imports: the failed press held nothing back.
        const confirmed = yield* client.imports.commit({ params, payload }).pipe(marcus)
        expect(confirmed.status).toBe("imported")
      })
    )

    it.effect(
      "a Take back whose send fails is refused as nothing saved and leaves 'Take-back failed, nothing was changed'",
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
        | DraftMoved
        | AcceptsTakenBack
        | BadRequestProblem
        | RequestRejected
        | InternalServerErrorProblem
        | CrossSiteRequest
        | HttpClientError,
        TestApiNeeds<"activity" | "imports" | "items">
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports", "items", "activity"])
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
        const itemsBefore = yield* client.items.list().pipe(marcus)
        yield* arm("takeBack")
        const refused = yield* client.imports
          .takeBack({ params, payload: takeBackOf(confirmed) })
          .pipe(marcus, Effect.exit)
        expect(Exit.findErrorOption(refused)).toEqual(O.some(StorageUnavailable.make({ during: "write" })))
        const trail = yield* client.activity.recent().pipe(marcus)
        const failed = A.filter(trail, (line) => line.action === "Take-back failed, nothing was changed")
        expect(A.map(failed, (line) => [line.detail, line.actorName])).toEqual([["kept.csv", "Marcus Oyelaran"]])
        expect(A.filter(trail, (line) => line.action === "Took back an import").length).toBe(0)
        const itemsAfter = yield* client.items.list().pipe(marcus)
        const still = yield* client.imports.get({ query: { row: [] }, params }).pipe(marcus)
        expect([itemsAfter.length, still.status]).toEqual([itemsBefore.length, "imported"])
      })
    )

    it.effect(
      "the check that the key works, when the calls cannot be counted, is refused with the sentence that says so",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | S.SchemaError
        | AiUnavailable
        | Forbidden
        | ModelCallsUncounted
        | ModelCallsUsedUp
        | NotSignedIn
        | StorageUnavailable
        | BadRequestProblem
        | RequestRejected
        | InternalServerErrorProblem
        | CrossSiteRequest
        | HttpClientError,
        TestApiNeeds<"system">
      > {
        const client = yield* HttpApiTest.groups(Api, ["system"])
        yield* arm("take")
        const refused = yield* client.system.checkAi().pipe(as("mem_marcus"), Effect.exit)
        expect(Exit.findErrorOption(refused)).toEqual(O.some(ModelCallsUncounted.make({ reason: uncountedSentence })))
        expect(uncountedSentence).toBe(
          "The AI calls could not be counted just now, so the model was not asked. Try again in a moment."
        )
        // Counted again, the check asks the model.
        const checked = yield* client.system.checkAi().pipe(as("mem_marcus"))
        expect(checked.reply).toBe("Hello there, how are you")
      })
    )
  }
)
