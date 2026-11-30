import { expect, it } from "@effect/vitest"
import { assertFailure, assertSome, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { vi } from "vitest"

import { ChangeRole } from "@inventory/access-contract/People/People.payload"
import { LastAdmin } from "@inventory/access-contract/People/People.rejection"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { auditEvents } from "@inventory/access-web/AuditEvents"
import { MemberId } from "@inventory/kernel/Ids"
import { Sentence } from "@inventory/kernel/Text"

import { changeRole, people, peopleRows, remove, setRole } from "../src/internal/People.atoms.ts"
import { accessRegistry } from "./Fixtures.ts"

const toast = vi.hoisted(() => vi.fn())
vi.mock("sonner", () => ({ toast: { error: toast } }))
vi.mock("@inventory/ui/ListTable", () => ({ ListTable: () => null }))

const dana = Person.make({
  memberId: MemberId.make("mem_dana"),
  name: "Dana Whitfield",
  email: O.some(AccountEmail.make("dana@example.test")),
  role: "admin",
  joinedAt: O.none()
})
const sam = Person.make({
  memberId: MemberId.make("mem_sam"),
  name: "Sam Okafor",
  email: O.some(AccountEmail.make("sam@example.test")),
  role: "viewer",
  joinedAt: O.none()
})
const danaAsEditor = Person.make({ ...dana, role: "editor" })

const lastAdmin = LastAdmin.make({ reason: Sentence.make("This organization must have an admin.") })
const encodeList = S.encodeEffect(S.toCodecJson(S.Array(Person)))
const encodePerson = S.encodeEffect(S.toCodecJson(Person))
const encodeRefusal = S.encodeEffect(S.toCodecJson(LastAdmin))
const readChange = S.decodeOption(S.fromJsonString(ChangeRole))

const cases = [
  { operation: "role", outcome: "refusal" },
  { operation: "role", outcome: "success" },
  { operation: "removal", outcome: "refusal" },
  { operation: "removal", outcome: "success" }
] as const

it.effect.each(cases)(
  "shows a pending $operation for the selected member and reconciles a $outcome",
  Effect.fnUntraced(function* ({
    operation,
    outcome
  }: (typeof cases)[number]): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
    toast.mockClear()
    const write = yield* Deferred.make<Response>()
    const arrived = yield* Deferred.make<{ readonly route: string; readonly payload: O.Option<ChangeRole> }>()
    const refreshedActivity = yield* Deferred.make<void>()
    const activity = { count: 0 }
    const stored = { list: [dana, sam] }
    const network = HttpClient.make(
      Effect.fnUntraced(function* (
        request: HttpClientRequest.HttpClientRequest,
        url: URL
      ): Effect.fn.Return<HttpClientResponse.HttpClientResponse> {
        if (request.method === "GET" && url.pathname === "/api/v1/people") {
          const json = yield* encodeList(stored.list).pipe(Effect.orDie)
          return HttpClientResponse.fromWeb(request, Response.json(json))
        }
        if (request.method === "GET" && url.pathname === "/api/v1/activity") {
          activity.count += 1
          if (activity.count === 2) yield* Deferred.succeed(refreshedActivity, undefined)
          return HttpClientResponse.fromWeb(request, Response.json([]))
        }
        const payload =
          P.hasProperty(request.body, "body") && request.body.body instanceof Uint8Array
            ? readChange(new TextDecoder().decode(request.body.body))
            : O.none()
        yield* Deferred.succeed(arrived, { route: `${request.method} ${url.pathname}`, payload })
        const response = yield* Deferred.await(write)
        return HttpClientResponse.fromWeb(request, response)
      })
    )
    const registry = yield* accessRegistry(network)
    yield* AtomRegistry.mount(registry, setRole)
    yield* AtomRegistry.mount(registry, remove)
    yield* AtomRegistry.mount(registry, peopleRows)
    yield* AtomRegistry.mount(registry, auditEvents)
    yield* AtomRegistry.getResult(registry, people, { suspendOnWaiting: true }).pipe(Effect.orDie)
    yield* AtomRegistry.getResult(registry, auditEvents, { suspendOnWaiting: true }).pipe(Effect.orDie)
    expect(activity.count).toBe(1)

    if (operation === "role") changeRole(registry)(dana, "editor")
    else registry.set(remove, dana)
    const sent = yield* Deferred.await(arrived)
    const shown = registry.get(peopleRows)
    if (operation === "role") {
      expect(sent.route).toBe("POST /api/v1/people/mem_dana/role")
      assertSome(sent.payload, ChangeRole.make({ role: "editor" }))
      expect(shown).toEqual([
        { person: danaAsEditor, saving: true },
        { person: sam, saving: false }
      ])
    } else {
      expect(sent.route).toBe("DELETE /api/v1/people/mem_dana")
      expect(shown).toEqual([{ person: sam, saving: false }])
    }

    if (outcome === "refusal") {
      const problem = yield* encodeRefusal(lastAdmin)
      yield* Deferred.succeed(write, Response.json(problem, { status: 409 }))
    } else if (operation === "role") {
      stored.list = [danaAsEditor, sam]
      const json = yield* encodePerson(danaAsEditor)
      yield* Deferred.succeed(write, Response.json(json))
    } else {
      stored.list = [sam]
      yield* Deferred.succeed(write, new Response(null, { status: 204 }))
    }

    const result = yield* operation === "role"
      ? AtomRegistry.getResult(registry, setRole, { suspendOnWaiting: true }).pipe(Effect.asVoid, Effect.result)
      : AtomRegistry.getResult(registry, remove, { suspendOnWaiting: true }).pipe(Effect.asVoid, Effect.result)
    if (outcome === "refusal") {
      assertFailure(result, lastAdmin)
      expect(registry.get(peopleRows)).toEqual([
        { person: dana, saving: false },
        { person: sam, saving: false }
      ])
      expect(toast).toHaveBeenCalledExactlyOnceWith(
        expect.any(String),
        expect.objectContaining({
          description:
            operation === "role"
              ? "Dana Whitfield's role was not changed. This organization must have an admin."
              : "Dana Whitfield was not removed. This organization must have an admin."
        })
      )
    } else {
      assertSuccess(result, undefined)
      expect(registry.get(peopleRows)).toEqual(A.map(stored.list, (person) => ({ person, saving: false })))
      expect(toast).not.toHaveBeenCalled()
      yield* Deferred.await(refreshedActivity)
      expect(activity.count).toBe(2)
    }
  })
)
