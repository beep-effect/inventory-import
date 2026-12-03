/**
 * The reference of a failure on our side (decisions "defect words with reference", "the reference on its own line"
 * and "a defect in the browser opens a trace for its report"). The claims that would hurt if wrong: a refusal carries
 * a reference and reads as a bug; a bug is reported twice, or an interrupt is reported at all; the reference the
 * person reads is not the one the report was sent under.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as O from "effect/Option"
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as RpcClientError from "effect/rpc/RpcClientError"

import { beforeEach, vi } from "vitest"

import { referenceLine, sayCause, sayError } from "@inventory/client/SayError.rules"
import { installFailureReporting } from "@inventory/client/SayError.runtime"
import { toastCause, toastError } from "@inventory/client/Toast.browser"
import { AccessReason, Forbidden } from "@inventory/kernel/AccessError"
import { TraceId, referenceHeader } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"

const toasted = vi.hoisted(() => ({
  calls: Array<{
    readonly title: string
    readonly description: unknown
    readonly style?: { readonly whiteSpace?: string } | undefined
  }>()
}))
vi.mock("sonner", () => ({
  toast: {
    error: (
      title: string,
      options: { readonly description: unknown; readonly style?: { readonly whiteSpace?: string } | undefined }
    ) => {
      toasted.calls.push({ title, description: options.description, style: options.style })
    }
  }
}))

const served = TraceId.make("7c6fb59b0e2d4a1f9c3b5d7e8f0a1b2c")
const opened = TraceId.make("0123456789abcdef0123456789abcdef")
/** The trace the reporting hook opens for any defect after the first: a second report would show it. */
const openedAgain = TraceId.make("fedcba9876543210fedcba9876543210")

const request = HttpClientRequest.get("http://localhost:5173/api/v1/activity")
/** The answer of a handler that died: an empty body with the status, and the headers given. */
const answered = (options: { readonly status: number; readonly headers: Readonly<Record<string, string>> }) =>
  new HttpClientError.HttpClientError({
    reason: new HttpClientError.StatusCodeError({
      request,
      response: HttpClientResponse.fromWeb(request, new Response(null, options))
    })
  })

/** What the app was handed, in order: a failure's tag-less mark, or a defect. */
const handed: Array<"Failure" | "Defect"> = []

beforeEach(() => {
  handed.length = 0
  toasted.calls.length = 0
  installFailureReporting({
    failure: () => {
      handed.push("Failure")
    },
    defect: () => {
      const before = A.filter(handed, (said) => said === "Defect").length
      handed.push("Defect")
      return O.some(before > 0 ? openedAgain : opened)
    }
  })
})

describe("the reference of a failure on our side", () => {
  it("is the trace id a 5xx answer carries, on a line of its own, and the same however often it is said", () => {
    const failed = answered({ status: 500, headers: { [referenceHeader]: served } })
    const said = sayError(failed, { fields: {} })
    expect(said.title).toBe("Something went wrong on our side")
    expect(said.reference).toEqual(O.some(served))
    expect(referenceLine(said)).toEqual(O.some(`Reference ${served}`))
    expect(sayError(failed, { fields: {} }).reference).toEqual(O.some(served))
    // A server's failure is not the browser's bug: it is logged once, never reported as a defect.
    expect(handed).toEqual(["Failure"])
  })

  it("reads a wrapped HTTP reference and leaves an absent wrapper cause without one", () => {
    const failed = answered({ status: 502, headers: { [referenceHeader]: served } })
    const wrapped = RpcClientError.RpcClientError.make({
      reason: HttpClientError.HttpClientErrorSchema.fromHttpClientError(failed)
    })
    expect(referenceLine(sayError(wrapped, { fields: {} }))).toEqual(O.some(`Reference ${served}`))
    const withoutCause = RpcClientError.RpcClientError.make({
      reason: HttpClientError.HttpClientErrorSchema.make({ kind: "DecodeError" })
    })
    expect(referenceLine(sayError(withoutCause, { fields: {} }))).toEqual(O.none())
  })

  it("reports callable and primitive failures each time", () => {
    const callable = () => undefined
    for (const failure of [callable, callable, "refused", "refused"]) sayError(failure, { fields: {} })
    expect(handed).toEqual(["Failure", "Failure", "Failure", "Failure"])
  })

  it("is none for a 5xx answer without the header, or with a value that is no trace id", () => {
    expect(sayError(answered({ status: 502, headers: {} }), { fields: {} }).reference).toEqual(O.none())
    expect(
      sayError(answered({ status: 500, headers: { [referenceHeader]: "<script>" } }), { fields: {} }).reference
    ).toEqual(O.none())
  })

  it("is none for a refusal, even one whose answer carried the header: a refusal is the app working", () => {
    const refused = Forbidden.make({
      detail: AccessReason.cases.MemberRole.make({ role: "viewer", organization: "Example Works", required: "editor" }),
      required: "editor"
    })
    const said = sayError(refused, { fields: {} })
    expect(said.reference).toEqual(O.none())
    expect(referenceLine(said)).toEqual(O.none())
    expect(
      sayError(answered({ status: 429, headers: { [referenceHeader]: served } }), { fields: {} }).reference
    ).toEqual(O.none())
    expect(handed).toEqual(["Failure", "Failure"])
  })

  it("is the trace the app opened for a defect met in the browser, reported once", () => {
    const cause = Cause.die(Invariant.make({ message: "a row with no id" }))
    const first = sayCause(cause, { fields: {} })
    expect(O.map(first, (said) => said.title)).toEqual(O.some("Something went wrong on our side"))
    expect(O.flatMap(first, (said) => said.reference)).toEqual(O.some(opened))
    expect(handed).toEqual(["Defect"])
  })

  it("is one report and one reference when a toast and then an alert say the same defect", () => {
    const cause = Cause.die(Invariant.make({ message: "a row with no id" }))
    toastCause(cause, { lead: O.none() })
    const alert = sayCause(cause, { fields: {} })
    expect(A.map(toasted.calls, (call) => call.description)).toEqual([
      `It may not have gone through. Reload the page to see what is stored before trying again.\nReference ${opened}`
    ])
    expect(O.flatMap(alert, (said) => said.reference)).toEqual(O.some(opened))
    expect(handed).toEqual(["Defect"])
  })

  it("says an answer whose status is no whole number as unreadable, never failing to say it", () => {
    const withStatus = (status: number) =>
      new HttpClientError.HttpClientError({
        reason: new HttpClientError.StatusCodeError({
          request,
          response: { ...HttpClientResponse.fromWeb(request, new Response(null, { status: 500 })), status }
        })
      })
    const unreadable = sayError(answered({ status: 418, headers: {} }), { fields: {} }).title
    expect([
      sayError(withStatus(500), { fields: {} }).title,
      sayError(withStatus(500.5), { fields: {} }).title,
      sayError(withStatus(Number.NaN), { fields: {} }).title
    ]).toEqual(["Something went wrong on our side", unreadable, unreadable])
  })

  it("reports nothing and says nothing for an interrupt", () => {
    expect(sayCause(Cause.interrupt(), { fields: {} })).toEqual(O.none())
    expect(handed).toEqual([])
  })

  it("is shown in a toast under the sentence, on its own line", () => {
    toastError(answered({ status: 500, headers: { [referenceHeader]: served } }), { lead: O.none() })
    toastError(
      Forbidden.make({
        detail: AccessReason.cases.MemberRole.make({
          role: "viewer",
          organization: "Example Works",
          required: "editor"
        }),
        required: "editor"
      }),
      { lead: O.none() }
    )
    expect(A.map(toasted.calls, (call) => call.description)).toEqual([
      `It may not have gone through. Reload the page to see what is stored before trying again.\nReference ${served}`,
      "You are a viewer in Example Works. This needs the editor role: ask an admin there."
    ])
    expect(A.map(toasted.calls, (call) => call.style?.whiteSpace)).toEqual(["pre-line", undefined])
  })
})
