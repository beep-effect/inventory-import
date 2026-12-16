/**
 * The access screens' way to the API: the client for the identity, people and activity groups, as a tag the app's
 * runtime provides, and the read and write atoms made against it. A screen here can reach these three groups and
 * nothing else.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as HttpApiClient from "effect/http-api/HttpApiClient"
import type * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"

import type { RequestValidation } from "@beep/locale/RequestValidation"

import type { ActivityApi, IdentityApi, PeopleApi } from "@inventory/access-contract/Access.contract"
import { makeApiAtoms } from "@inventory/client/Api.runtime"
import type { SameOrigin } from "@inventory/kernel/SameOrigin"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "./internal/identity.ts"

/**
 * What the whole API can answer on any endpoint, whatever its group: the errors of the two middlewares the app puts
 * on its assembled `Api` (a cross-site refusal, a problem document).
 */
type AnyEndpointError =
  | StorageUnavailable
  | HttpApiMiddleware.Error<HttpApiMiddleware.ProblemDetails | RequestValidation | SameOrigin>

/**
 * The typed client for the access context's three groups.
 *
 * @category models
 */
export type AccessApiClient = HttpApiClient.Client<
  typeof IdentityApi | typeof PeopleApi | typeof ActivityApi,
  AnyEndpointError
>

/**
 * What the access client is: the typed client for the identity, people and activity groups.
 *
 * @category services
 */
export interface AccessClientShape extends AccessApiClient {}

/**
 * The access client, as the app's runtime provides it (from its one client for the whole API).
 *
 * @category services
 */
export class AccessClient extends Context.Service<AccessClient, AccessClientShape>()($I.id("AccessClient")) {}

/**
 * Reads, writes and the write retries against the access groups, as atoms on the app's one runtime.
 *
 * @category constants
 */
export const accessApi = makeApiAtoms(AccessClient)
