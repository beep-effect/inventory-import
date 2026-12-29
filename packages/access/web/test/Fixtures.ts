import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as HttpClient from "effect/http/HttpClient"
import type * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { IdentityApi, PeopleApi } from "@inventory/access-contract/Access.contract"
import { AccessMemberApi } from "@inventory/access-domain/AccessMember.api"
import { AccessClient } from "@inventory/access-web/Access.runtime"
import { provideApi } from "@inventory/client/Api.runtime"
import { Invariant } from "@inventory/kernel/Invariant"

/** A registry owned by the test scope. */
export const makeRegistry = (options?: Parameters<typeof AtomRegistry.make>[0]) =>
  Effect.acquireRelease(
    Effect.sync(() => AtomRegistry.make(options)),
    (registry) => Effect.sync(() => registry.dispose())
  )

/** Keeps a TanStack mount alive for the duration of the test. */
export const mount = (open: () => () => void) => Effect.acquireRelease(Effect.sync(open), (close) => Effect.sync(close))

const accessGroups = HttpApi.make("access").add(IdentityApi).add(PeopleApi).prefix("/api/v1")

/**
 * The real typed {@link AccessClient} on a test's network, mounted in a scoped registry by {@link makeRegistry}.
 * {@link provideApi} supplies the client layer to the API runtime after merging it with the {@link AccessMemberApi}
 * client layer if the test provides one through `model`.
 */
export const accessRegistry = ({
  network,
  initialValues,
  model
}: {
  readonly network: HttpClient.HttpClient
  readonly initialValues: ReadonlyArray<readonly [Atom.Atom<unknown>, unknown]>
  readonly model: O.Option<Layer.Layer<typeof AccessMemberApi.Client.Identifier>>
}) => {
  const http = HttpApiClient.make(accessGroups, { baseUrl: "http://localhost" }).pipe(
    Layer.effect(AccessClient),
    Layer.provide(Layer.succeed(HttpClient.HttpClient)(network))
  )
  return makeRegistry({
    initialValues: [
      ...initialValues,
      O.match(model, { onNone: () => provideApi(http), onSome: (given) => http.pipe(Layer.merge(given), provideApi) })
    ]
  })
}

/** The access model answering reads only: Activity by `read`, and the people by `people`. A change sent to it dies. */
export const readingModel = ({
  people,
  read
}: {
  readonly people: (typeof AccessMemberApi.Client.Service)["People"]
  readonly read: (typeof AccessMemberApi.Client.Service)["AuditTrail"]
}) => {
  const unexpected = () => Effect.die(Invariant.make({ message: "Unexpected change sent to a reading client" }))
  return O.some(
    Layer.succeed(
      AccessMemberApi.Client,
      AccessMemberApi.Client.of({
        People: people,
        ChangeRole: unexpected,
        RemoveMember: unexpected,
        AuditTrail: read
      })
    )
  )
}

/** {@link readingModel} for a screen that must not read the people. */
export const auditModel = (read: (typeof AccessMemberApi.Client.Service)["AuditTrail"]) =>
  readingModel({
    read,
    people: () => Effect.die(Invariant.make({ message: "Unexpected people read on the audit client" }))
  })
