/**
 * The deployed integration stage as the trial checks' tests stand it in: answers in order, and a signed-in answer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { vi } from "vitest"

import { withStatics } from "@beep/schema/SchemaUtils"

/**
 * A fetch that answers in order, with one answer replaceable by its step's index.
 *
 * @category constructors
 */
export const answering = (input: {
  readonly answers: ReadonlyArray<() => Response>
  readonly overrides?: Readonly<Record<number, () => Response>>
}) => {
  const fetch = vi.fn<typeof globalThis.fetch>()
  const overrides = input.overrides ?? {}
  A.forEach(input.answers, (answer, index) => {
    fetch.mockResolvedValueOnce((overrides[index] ?? answer)())
  })
  return fetch
}

/**
 * A signed-in answer: the session cookie and, as Better Auth's last-login-method plugin sets it, the method used.
 *
 * @category constructors
 */
export const session =
  (token = "signed") =>
  () =>
    new Response("{}", {
      status: 200,
      headers: new Headers([
        ["set-cookie", `__Secure-inventory.session_token=${token}; Path=/; HttpOnly; Secure`],
        ["set-cookie", "inventory.last_login_method=email; Path=/"]
      ])
    })

/**
 * Every request recorded by an `answering` fetch, as `Request` instances in call order.
 *
 * @category constructors
 */
export const sentRequests = (fetch: ReturnType<typeof answering>) =>
  A.map(fetch.mock.calls, ([url, init]) => new Request(url, init))

const JsonBodyFields = S.fromJsonString(S.Record(S.String, S.Unknown)).pipe(
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

/**
 * Decode a JSON request body from a test `RequestInit` payload into a plain key-value record.
 *
 * @category constructors
 */
export const decodeJsonBody = (body: unknown): Record<string, unknown> => {
  const text = P.isString(body)
    ? O.some(body)
    : body instanceof Uint8Array || body instanceof ArrayBuffer
      ? O.some(new TextDecoder().decode(body))
      : O.none<string>()
  return text.pipe(
    O.filter(Str.isNonEmpty),
    O.flatMap(JsonBodyFields.decodeUnknownOption),
    O.getOrElse((): Record<string, unknown> => R.empty())
  )
}

/**
 * Wrap a synchronous route responder as a `typeof globalThis.fetch` Vitest mock.
 *
 * @category constructors
 */
export const createMockFetch = (
  routeInput: (args: {
    readonly input: Parameters<typeof globalThis.fetch>[0]
    readonly init: Parameters<typeof globalThis.fetch>[1]
  }) => Response
): typeof globalThis.fetch => {
  const mockFetch = vi.fn<typeof globalThis.fetch>()
  mockFetch.mockImplementation((input, init) =>
    vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(routeInput({ input, init }))(input, init)
  )
  return mockFetch
}
