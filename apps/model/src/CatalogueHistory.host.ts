/**
 * Staging's private Git binding. The model chooses the owner of a write and the session
 * chooses the owner of a read. Both hold a writer ticket until the Git Worker answers.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import type * as HttpBody from "effect/http/HttpBody"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { CatalogueHistory } from "@inventory/catalog-domain/Import/CatalogueHistory.external"
import { CatalogueEntry } from "@inventory/catalog-domain/Import/values/CatalogueEntry.value"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { OrganizationRecords } from "@inventory/kernel/OrganizationRecords"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"

const commit = S.String.check(S.isPattern(/^[a-f0-9]{40}$/)).pipe(withStatics((schema) => ({ is: S.is(schema) })))
const strict = { onExcessProperty: "error" } as const
const receipt = S.decodeUnknownEffect(S.Struct({ commit }), strict)
const located = S.decodeUnknownEffect(
  S.Struct({
    repositoryId: S.OptionFromNullOr(S.String.check(S.isPattern(/^[0-9A-HJKMNP-TV-Z]{26}$/)))
  }),
  strict
)
const erased = S.decodeUnknownEffect(S.Struct({ erased: S.Literal(true) }), strict)
const listed = S.decodeUnknownEffect(
  S.Struct({
    entries: S.Array(
      S.Struct({
        change: S.String.check(S.isPattern(/^[a-f0-9-]{36}\/[1-9][0-9]*$/)),
        commit
      })
    )
  }),
  strict
)
const missing = S.is(S.Struct({ missing: S.Literal(true) }))
const read = S.decodeUnknownEffect(S.Struct({ file: S.String }), strict)
const file = S.fromJsonString(CatalogueEntry).pipe(
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema),
    decodeUnknownEffect: S.decodeUnknownEffect(schema, strict)
  }))
)
const refused = HttpServerResponse.empty({ status: 404 })
const failed = () => StorageUnavailable.make({ during: "Write" })
const unreadable = () => StorageUnavailable.make({ during: "Read" })

const GitCall = S.TaggedUnion({
  Locate: { organizationId: S.String },
  Erase: { organizationId: S.String, repositoryId: S.String },
  Write: { organizationId: S.String, file: S.String },
  List: { organizationId: S.String },
  Read: { organizationId: S.String, commit }
})
type GitCall = typeof GitCall.Type

/** Messages accepted by the private Git Worker.
 * @category constructors
 */
export const gitCalls = GitCall.cases

interface Binding {
  readonly catalogue: (request: unknown) => unknown
}
// workerd creates a service stub's methods on property access.
const bound = (value: unknown): value is Binding => P.isObject(value) && P.isFunction(value["catalogue"])

/**
 * The Git Worker has no public history endpoint. Read the binding anew on each attempt.
 *
 * @category constructors
 */
export const catalogueOn = (binding: () => unknown) => {
  const call = Effect.fn("CatalogueHistory.call")((request: GitCall) =>
    Effect.try({
      try: () => {
        const worker = binding()
        return bound(worker) ? worker.catalogue(request) : O.none()
      },
      catch: failed
    }).pipe(
      Effect.filterOrFail(P.isPromiseLike, failed),
      Effect.flatMap((reply) => Effect.tryPromise({ try: () => reply, catch: failed }))
    )
  )
  const locate = Effect.fn("CatalogueHistory.locate")((organizationId: OrganizationId) =>
    call(gitCalls.Locate.make({ organizationId })).pipe(
      Effect.flatMap(located),
      Effect.mapBoth({ onSuccess: ({ repositoryId }) => repositoryId, onFailure: failed })
    )
  )
  const erase = Effect.fn("CatalogueHistory.erase")(
    (input: { readonly organizationId: OrganizationId; readonly repositoryId: string }) =>
      call(gitCalls.Erase.make(input)).pipe(Effect.flatMap(erased), Effect.mapError(failed), Effect.asVoid)
  )

  const layer = (records: Pick<OrganizationRecords["Service"], "write">) =>
    CatalogueHistory.toLayer(
      Effect.succeed(
        CatalogueHistory.of({
          write: Effect.fn("CatalogueHistory.write")(function* ({
            entry
          }): Effect.fn.Return<O.Option<{ readonly commit: string }>, StorageUnavailable> {
            const organizationId = entry.key.organizationId
            const text = yield* file.encodeEffect(entry).pipe(Effect.mapError(failed))
            return yield* records.write({
              organizationId,
              run: call(gitCalls.Write.make({ organizationId, file: text })).pipe(
                Effect.flatMap(receipt),
                Effect.mapError(failed)
              )
            })
          })
        })
      )
    )

  const lookup = Effect.fn("CatalogueHistory.lookup")(function* ({
    organizationId,
    search
  }: {
    readonly organizationId: OrganizationId
    readonly search: URLSearchParams
  }): Effect.fn.Return<
    HttpServerResponse.HttpServerResponse,
    StorageUnavailable | S.SchemaError | HttpBody.HttpBodyError
  > {
    if (search.size === 0) {
      const result = yield* call(gitCalls.List.make({ organizationId })).pipe(Effect.flatMap(listed))
      return yield* HttpServerResponse.json(result)
    }
    const hash = search.get("commit")
    if (search.size !== 1 || !commit.is(hash)) return refused
    const answer = yield* call(gitCalls.Read.make({ organizationId, commit: hash }))
    if (missing(answer)) return refused
    const result = yield* read(answer)
    const entry = yield* file.decodeUnknownEffect(result.file)
    if (entry.key.organizationId !== organizationId) return refused
    return yield* HttpServerResponse.schemaJson(CatalogueEntry)(entry)
  }, Effect.mapError(unreadable))

  const currentAdmin = Effect.fn("CatalogueHistory.currentAdmin")(function* (
    sessions: SessionLookupShape
  ): Effect.fn.Return<O.Option<OrganizationId>, StorageUnavailable, HttpServerRequest.HttpServerRequest> {
    const request = yield* HttpServerRequest.HttpServerRequest
    const verdict = yield* sessions.verdictOf(request.headers).pipe(
      Effect.asSome,
      Effect.catchTag("NotSignedIn", () => Effect.succeedNone)
    )
    if (O.isNone(verdict) || O.isSome(verdict.value.impersonator)) return O.none()
    const { member } = verdict.value
    if (member.role !== "admin") return O.none()
    const { organizationId } = member
    const current = yield* sessions.memberNow(member)
    if (
      !O.exists(current, (now) => now.role === "admin" && now.organizationId === organizationId && now.id === member.id)
    )
      return O.none()
    return O.some(organizationId)
  })

  const serve = Effect.fn("CatalogueHistory.serve")(
    function* ({
      records,
      sessions
    }: {
      readonly records: Pick<OrganizationRecords["Service"], "write">
      readonly sessions: SessionLookupShape
    }): Effect.fn.Return<
      HttpServerResponse.HttpServerResponse,
      StorageUnavailable,
      HttpServerRequest.HttpServerRequest
    > {
      const request = yield* HttpServerRequest.HttpServerRequest
      const url = HttpServerRequest.toURL(request)
      if (request.method !== "GET" || O.isNone(url)) return refused
      const admin = yield* currentAdmin(sessions)
      if (O.isNone(admin)) return refused
      const organizationId = admin.value
      const answer = yield* records.write({
        organizationId,
        run: lookup({ organizationId, search: url.value.searchParams })
      })
      return O.isSome(answer) ? answer.value : refused
    },
    Effect.orElseSucceed(() => HttpServerResponse.empty({ status: 503 })),
    Effect.map(HttpServerResponse.setHeader("cache-control", "private, no-store"))
  )
  return { locate, erase, layer, serve }
}
