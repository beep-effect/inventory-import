import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as HttpClient from "effect/http/HttpClient"
import type * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { ActivityApi, IdentityApi, PeopleApi } from "@inventory/access-contract/Access.contract"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { AccessClient } from "@inventory/access-web/Access.runtime"
import { provideApi } from "@inventory/client/Api.runtime"

/** An address as `AccountEmail` decodes it (trimmed, lower case), for a fixture built outside an Effect. */
export const accountEmail = (text: string): AccountEmail => Effect.runSync(S.decodeEffect(AccountEmail)(text))

/** A registry owned by the test scope. */
export const makeRegistry = (options?: Parameters<typeof AtomRegistry.make>[0]) =>
  Effect.acquireRelease(
    Effect.sync(() => AtomRegistry.make(options)),
    (registry) => Effect.sync(() => registry.dispose())
  )

/** Keeps a TanStack mount alive for the duration of the test. */
export const mount = (open: () => () => void) => Effect.acquireRelease(Effect.sync(open), (close) => Effect.sync(close))

const accessGroups = HttpApi.make("access").add(IdentityApi).add(PeopleApi).add(ActivityApi).prefix("/api/v1")

/** The real typed access client on a test's network, mounted in a scoped registry. */
export const accessRegistry = ({
  network,
  initialValues
}: {
  readonly network: HttpClient.HttpClient
  readonly initialValues: ReadonlyArray<readonly [Atom.Atom<unknown>, unknown]>
}) =>
  makeRegistry({
    initialValues: [
      ...initialValues,
      provideApi(
        Layer.effect(AccessClient, HttpApiClient.make(accessGroups, { baseUrl: "http://localhost" })).pipe(
          Layer.provide(Layer.succeed(HttpClient.HttpClient)(network))
        )
      )
    ]
  })
