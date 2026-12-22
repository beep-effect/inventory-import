/**
 * The app provides {@link AccessClient} for identity and the remaining People HTTP calls.
 * Activity reads its rows from the member client in Access/AccessModel.runtime.ts.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as HttpApiClient from "effect/http-api/HttpApiClient"
import type * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"

import type { RequestValidation } from "@beep/locale/RequestValidation"

import type { IdentityApi, PeopleApi } from "@inventory/access-contract/Access.contract"
import { makeApiAtoms } from "@inventory/client/Api.runtime"
import type { SameOrigin } from "@inventory/kernel/SameOrigin"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "./internal/identity.ts"

/**
 * Errors shared by every API group include cross-site refusals from {@link SameOrigin}, invalid requests from
 * {@link RequestValidation}, problem documents and {@link StorageUnavailable}.
 */
type AnyEndpointError =
  | StorageUnavailable
  | HttpApiMiddleware.Error<HttpApiMiddleware.ProblemDetails | RequestValidation | SameOrigin>

/**
 * The typed client for {@link IdentityApi} and {@link PeopleApi}.
 *
 * @category models
 */
export type AccessApiClient = HttpApiClient.Client<typeof IdentityApi | typeof PeopleApi, AnyEndpointError>

/**
 * The {@link AccessApiClient} provided under the {@link AccessClient} service tag.
 *
 * @category services
 */
export interface AccessClientShape extends AccessApiClient {}

/**
 * The app provides {@link AccessClientShape} from its shared API client. Screens use {@link accessApi}
 * to query or update access data through this service.
 *
 * @category services
 */
export class AccessClient extends Context.Service<AccessClient, AccessClientShape>()($I.id("AccessClient")) {}

/**
 * The read, write and retry atoms {@link makeApiAtoms} builds for {@link AccessClient} on the app's one
 * runtime.
 *
 * @category constants
 */
export const accessApi = makeApiAtoms(AccessClient)
