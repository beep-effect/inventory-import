/**
 * Handlers read the actor with `yield* CurrentActor` (from the identity middleware, never from the request) and call
 * one service each. Every write starts with `requireRole`; the cross-site check has already run (SameOrigin.layer.ts).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import type * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import type * as HttpApiGroup from "effect/http-api/HttpApiGroup"

import { OpenRouter } from "@beep/openrouter/OpenRouter"

import { activityCount, activityEndpoints, identityEndpoints, peopleEndpoints } from "@inventory/access-host/Http"
import {
  assistantEndpoints,
  importsEndpoints,
  itemsEndpoints,
  teamChannelEndpoints
} from "@inventory/catalog-host/Http"
import type { CurrentActor } from "@inventory/kernel/Actor"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { Api, SystemStatus } from "../api/v1/Api.contract.ts"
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
  const countActivity = yield* activityCount
  const status = Effect.fn("system.status")(function* (): Effect.fn.Return<
    SystemStatus,
    StorageUnavailable,
    CurrentActor
  > {
    const count = yield* countActivity()
    return SystemStatus.make({ database: { ok: true, activityCount: count }, ai: aiStatusOf(openRouter.status) })
  })
  return { status }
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
    Effect.Services<typeof importsEndpoints> | Effect.Services<typeof teamChannelEndpoints>
  > {
    const endpoints = { ...(yield* importsEndpoints), ...(yield* teamChannelEndpoints) }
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
