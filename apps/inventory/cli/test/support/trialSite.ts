/**
 * The deployed integration stage as the trial checks' tests stand it in: answers in order, and a signed-in answer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import { vi } from "vitest"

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
