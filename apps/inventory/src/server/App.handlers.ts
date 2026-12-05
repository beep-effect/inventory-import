/**
 * Handlers read the actor with `yield* CurrentActor` (from the identity middleware, never from the request) and call
 * one service each. Every write starts with `requireRole`; the cross-site check has already run (SameOrigin.layer.ts).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import type * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import type * as HttpApiGroup from "effect/http-api/HttpApiGroup"

import { OpenRouter } from "@beep/openrouter/OpenRouter"

import { activityCount, activityEndpoints, identityEndpoints, peopleEndpoints } from "@inventory/access-host/Http"
import type { AiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { assistantEndpoints, importsEndpoints, itemsEndpoints } from "@inventory/catalog-host/Http"
import { askModel, modelIsOn } from "@inventory/catalog-host/Model"
import type { Forbidden } from "@inventory/kernel/AccessError"
import type { CurrentActor } from "@inventory/kernel/Actor"
import { requireRole } from "@inventory/kernel/Actor"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import {
  ModelAllowanceGateway,
  ModelCallsUncounted,
  ModelCallsUsedUp
} from "@inventory/usage-contract/Allowance/ModelAllowance.port"
import { AllowanceAnswer } from "@inventory/usage-contract/Allowance/values/AllowanceAnswer.value"

import { AiCheck, Api, SystemStatus } from "../api/v1/Api.contract.ts"
import { aiStatusOf } from "./Model.layer.ts"
import { finishingWrites } from "./WhenLeft.rules.ts"

/** All endpoints of a group registered with the middleware declared by their contract. */
type Implemented<Group extends HttpApiGroup.Constraint> = HttpApiBuilder.Handlers<
  HttpApiEndpoint.Middleware<HttpApiGroup.Endpoints<Group>>,
  Group["endpoints"],
  keyof Group["endpoints"]
>

/** What each endpoint of the system group does: the app's own, so it is built here. */
const systemEndpoints = Effect.gen(function* () {
  const openRouter = yield* OpenRouter
  const allowance = yield* ModelAllowanceGateway
  const countActivity = yield* activityCount
  const status = Effect.fn("system.status")(function* (): Effect.fn.Return<
    SystemStatus,
    StorageUnavailable,
    CurrentActor
  > {
    const count = yield* countActivity()
    return SystemStatus.make({ database: { ok: true, activityCount: count }, ai: aiStatusOf(openRouter.status) })
  })
  const checkAi = Effect.fn("system.checkAi")(function* (): Effect.fn.Return<
    AiCheck,
    AiUnavailable | Forbidden | ModelCallsUsedUp | ModelCallsUncounted,
    CurrentActor
  > {
    // It spends the key: an editor or above, like any write, and one of the day's model calls.
    yield* requireRole("editor")
    if (modelIsOn(openRouter.status)) {
      const call = yield* allowance.take("Check")
      if (AllowanceAnswer.guards.UsedUp(call)) return yield* ModelCallsUsedUp.make({ reason: call.reason })
      if (AllowanceAnswer.guards.Uncounted(call)) return yield* ModelCallsUncounted.make({ reason: call.reason })
    }
    const [took, answer] = yield* Effect.timed(
      askModel(openRouter, {
        name: "greeting",
        prompt: "Reply with a five-word greeting.",
        schema: S.Struct({ greeting: S.String })
      })
    )
    return AiCheck.make({
      model: answer.answeredBy.model,
      reply: answer.value.greeting,
      millis: took,
      answeredBy: answer.answeredBy
    })
  })
  return { status, checkAi }
})

const SystemHandlers = HttpApiBuilder.group(
  Api,
  "system",
  Effect.fnUntraced(function* (handlers): Effect.fn.Return<
    Implemented<(typeof Api.groups)["system"]>,
    never,
    Effect.Services<typeof systemEndpoints>
  > {
    const endpoints = yield* systemEndpoints
    return handlers.handleAll(finishingWrites(endpoints, Api.groups.system.endpoints))
  })
)

// The access context's three groups: what each endpoint does is the host's; the Layer is built here, against `Api`.
const ActivityHandlers = HttpApiBuilder.group(
  Api,
  "activity",
  Effect.fnUntraced(function* (handlers): Effect.fn.Return<
    Implemented<(typeof Api.groups)["activity"]>,
    never,
    Effect.Services<typeof activityEndpoints>
  > {
    const endpoints = yield* activityEndpoints
    return handlers.handleAll(finishingWrites(endpoints, Api.groups.activity.endpoints))
  })
)
const IdentityHandlers = HttpApiBuilder.group(
  Api,
  "identity",
  Effect.fnUntraced(function* (handlers): Effect.fn.Return<
    Implemented<(typeof Api.groups)["identity"]>,
    never,
    Effect.Services<typeof identityEndpoints>
  > {
    const endpoints = yield* identityEndpoints
    return handlers.handleAll(finishingWrites(endpoints, Api.groups.identity.endpoints))
  })
)
const PeopleHandlers = HttpApiBuilder.group(
  Api,
  "people",
  Effect.fnUntraced(function* (handlers): Effect.fn.Return<
    Implemented<(typeof Api.groups)["people"]>,
    never,
    Effect.Services<typeof peopleEndpoints>
  > {
    const endpoints = yield* peopleEndpoints
    return handlers.handleAll(finishingWrites(endpoints, Api.groups.people.endpoints))
  })
)

// The catalog's three groups, built the same way: what each endpoint does is the catalog's (`catalog-domain`, handed on
// by its host); the Layer is built here, against `Api`.
const ImportHandlers = HttpApiBuilder.group(
  Api,
  "imports",
  Effect.fnUntraced(function* (handlers): Effect.fn.Return<
    Implemented<(typeof Api.groups)["imports"]>,
    never,
    Effect.Services<typeof importsEndpoints>
  > {
    const endpoints = yield* importsEndpoints
    return handlers.handleAll(finishingWrites(endpoints, Api.groups.imports.endpoints))
  })
)
const ItemHandlers = HttpApiBuilder.group(
  Api,
  "items",
  Effect.fnUntraced(function* (handlers): Effect.fn.Return<
    Implemented<(typeof Api.groups)["items"]>,
    never,
    Effect.Services<typeof itemsEndpoints>
  > {
    const endpoints = yield* itemsEndpoints
    return handlers.handleAll(finishingWrites(endpoints, Api.groups.items.endpoints))
  })
)
const AssistantHandlers = HttpApiBuilder.group(
  Api,
  "assistant",
  Effect.fnUntraced(function* (handlers): Effect.fn.Return<
    Implemented<(typeof Api.groups)["assistant"]>,
    never,
    Effect.Services<typeof assistantEndpoints>
  > {
    const endpoints = yield* assistantEndpoints
    return handlers.handleAll(finishingWrites(endpoints, Api.groups.assistant.endpoints))
  })
)

/**
 * Every endpoint of the API contract, implemented. `App.layer.ts` provides the services they need.
 *
 * @category layers
 */
export const Handlers = Layer.mergeAll(
  SystemHandlers,
  IdentityHandlers,
  ActivityHandlers,
  ImportHandlers,
  ItemHandlers,
  PeopleHandlers,
  AssistantHandlers
)
