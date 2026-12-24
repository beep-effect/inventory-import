/**
 * The Catalog member Api and the HTTP client for imports and assistant. The app provides both clients
 * to the atom runtime and binds the HTTP helpers and the live-read client at start (`configureCatalog`). Until it
 * does, every call dies with `CatalogUnbound`, each through its own channel (a call's Effect, a fiber that dies, a
 * runtime whose every run dies): a mistake in the app's start, said where the call is made, never a thrown `Error`.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as HttpApiClient from "effect/http-api/HttpApiClient"
import type * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"

import type { RequestValidation } from "@beep/locale/RequestValidation"

import type { AssistantApi, ImportsApi } from "@inventory/catalog-contract/Catalog.contract"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { makeApiAtoms } from "@inventory/client/Api.runtime"
import type { Api, Call, Fork } from "@inventory/client/Call.runtime"
import { makeApi } from "@inventory/client/Call.runtime"
import type { LiveReads } from "@inventory/client/Model.runtime"
import { makeModelAtoms } from "@inventory/client/Model.runtime"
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
 * The typed client for the catalog's HTTP groups.
 *
 * @category models
 */
export type CatalogApiClient = HttpApiClient.Client<typeof ImportsApi | typeof AssistantApi, AnyEndpointError>
/**
 * The name the screens that moved here call the client by.
 *
 * @category models
 */
export type Client = CatalogApiClient

/**
 * The groups available to the catalog screens.
 *
 * @category services
 */
export interface CatalogClientShape {
  /** The import history, staging and review endpoints. */
  readonly imports: CatalogApiClient["imports"]
  /** The endpoint that interprets requests about the table's view. */
  readonly assistant: CatalogApiClient["assistant"]
}

/**
 * The catalog client, as the app's runtime provides it (from its one client for the whole API).
 *
 * @category services
 */
export class CatalogClient extends Context.Service<CatalogClient, CatalogClientShape>()($I.id("CatalogClient")) {}

/**
 * What the app hands over at start: the three calls bound to its runtime, the runtime, and where the API is.
 *
 * @category models
 */
export type CatalogBinding = Api<CatalogApiClient> & {
  /** The app's one runtime: reading a chosen file and restoring saved progress run on it, so Cancel reaches them. */
  readonly runtime: ManagedRuntime.ManagedRuntime<never, never>
  /** The path every endpoint is under ("/api/v1"), for the one request sent as the page closes. */
  readonly apiPrefix: string
  /** Opens Catalog watches on the member's address. HTTP-only test runtimes give none. */
  readonly model: O.Option<LiveReads<Context.Service.Identifier<typeof CatalogMemberApi.Client>, never>>
}

/**
 * A catalog call ran before the app bound its runtime
 *
 * **Details**
 *
 * The app calls {@link configureCatalog} at startup before a screen can use its client.
 *
 * @see {@link CatalogUnbound.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class CatalogUnbound extends S.TaggedError<CatalogUnbound, { readonly brand: unique symbol }>(
  $I.id("CatalogUnbound")
)("CatalogUnbound", { message: S.String }, { description: "A catalog call ran before the app bound its runtime" }) {}
export declare namespace CatalogUnbound {
  /**
   * `CatalogUnbound` encoded.
   *
   * @see {@link CatalogUnbound} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CatalogUnbound"
    readonly message: string
  }
}

/**
 * What a call meets before the app binds the screens: a runtime whose client dies with `CatalogUnbound`, built on
 * first use (a `ManagedRuntime` builds its layer then), so every call, fork and run on it dies the same way.
 */
const unboundRuntime = CatalogUnbound.make({
  message: "configureCatalog was not called before a catalog screen ran"
}).pipe(Effect.die, Layer.effect(CatalogClient), ManagedRuntime.make)

/** The binding before `configureCatalog`: the same three calls and runtime, each dying with `CatalogUnbound`. */
const unbound: Api<CatalogApiClient> & { readonly runtime: ManagedRuntime.ManagedRuntime<never, never> } = {
  ...makeApi(unboundRuntime, CatalogClient),
  runtime: unboundRuntime
}

let bound: O.Option<CatalogBinding> = O.none()

/**
 * Binds the catalog screens to the app's runtime. The app calls it once, before it mounts a screen.
 *
 * @category programs
 */
export const configureCatalog = (binding: CatalogBinding): void => {
  bound = O.some(binding)
}

/** The app's binding, or, before `configureCatalog`, the one whose every call dies with `CatalogUnbound`. */
const binding = (): Api<CatalogApiClient> & { readonly runtime: ManagedRuntime.ManagedRuntime<never, never> } =>
  O.match(bound, { onNone: () => unbound, onSome: identity })

/**
 * One write as an Effect, for a write that is not an atom's (the review's draft sends its saves itself). A failure
 * that may pass is sent again, twice at most; a refusal is not. A write names what it acts on, so a retry after a lost
 * answer adds nothing. The binding is read when it runs.
 *
 * @category programs
 */
export const callWrite: Call<CatalogApiClient> = (use) => Effect.suspend(() => binding().callWrite(use))

/**
 * One request as an Effect, sent once whatever its answer: the confirm of an import, whose outcome only the server
 * knows, so a lost answer is asked about and never sent again. The binding is read when it runs.
 *
 * @category programs
 */
export const call: Call<CatalogApiClient> = (use) => Effect.suspend(() => binding().call(use))

/**
 * Runs a longer program against the API in the background; interrupting its fiber aborts its requests.
 *
 * @category programs
 */
export const fork: Fork<CatalogApiClient> = (use) => binding().fork(use)

/**
 * Reads, writes and the write retries against the catalog groups, as atoms on the app's one runtime.
 *
 * @category constants
 */
export const catalogApi = makeApiAtoms(CatalogClient)

/**
 * Catalog commands, model reads and watches. Commands and reads use the member client in the app's atom runtime.
 *
 * @category constants
 */
export const catalogModel = makeModelAtoms(CatalogMemberApi.Client, {
  liveClient: (member) =>
    Layer.unwrap(
      Effect.sync(() =>
        bound.pipe(
          O.flatMap((binding) => binding.model),
          O.match({
            onNone: () =>
              CatalogUnbound.make({ message: "configureCatalog received no Catalog live-read client" }).pipe(
                Effect.die,
                Layer.effect(CatalogMemberApi.Client)
              ),
            onSome: ({ liveClient }) => liveClient(member)
          })
        )
      )
    )
})

/**
 * The app's runtime, for work that is not an API call: reading a chosen file, restoring saved progress.
 *
 * @category getters
 */
export const catalogRuntime = (): ManagedRuntime.ManagedRuntime<never, never> => binding().runtime

/**
 * The path every endpoint is under, as the app bound it; none before it does.
 *
 * @category getters
 */
export const apiPrefixOf = (): O.Option<string> => O.map(bound, (bound) => bound.apiPrefix)
