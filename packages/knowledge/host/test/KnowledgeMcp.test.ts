/**
 * The knowledge MCP route over HTTP: a call without a grant, or with one the grant check refuses, is refused before
 * anything is read; a granted agent is offered the two reads, `GetWorkItem` and `ListMyProposals`, each marked
 * read-only, and a write tool asked by name is refused and nothing is sent.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

import { UnknownValue } from "@beep/schema/Wire"

import type { KnowledgeNeed } from "@inventory/knowledge-contract/values/KnowledgeNeed.value"
import { WorkItemAnswer } from "@inventory/knowledge-contract/values/WorkItemAnswer.value"
import { KnowledgeMcp, knowledgeMcpPath } from "@inventory/knowledge-host/KnowledgeMcp"

import { grantToken, notKnown, siteClient } from "./knowledgeSite.ts"

class CallFailed extends S.TaggedError<CallFailed, { readonly brand: unique symbol }>()("CallFailed", {
  step: S.String.annotateKey({ description: "Which step of the call failed." })
}) {}

/** A `tools/list` answer: each tool's name and whether it is marked read-only. */
class ListedTools extends S.Opaque<ListedTools, { readonly brand: unique symbol }>()(
  S.Struct({
    result: S.Struct({
      tools: S.Array(
        S.Struct({
          name: S.String.annotateKey({ description: "The tool's name." }),
          annotations: S.Struct({
            readOnlyHint: S.Boolean.annotateKey({ description: "Whether the tool only reads." })
          }).annotateKey({ description: "What the tool says of itself." })
        })
      ).annotateKey({ description: "The tools offered." })
    }).annotateKey({ description: "The answer." })
  })
) {
  static readonly decodeEffect = S.decodeEffect(S.fromJsonString(this))
}

/** A refused call: its JSON-RPC error. */
class RefusedCall extends S.Opaque<RefusedCall, { readonly brand: unique symbol }>()(
  S.Struct({
    error: S.Struct({
      code: S.Int.annotateKey({ description: "The JSON-RPC error code." }),
      message: S.String.annotateKey({ description: "Why, in words." })
    }).annotateKey({ description: "The error." })
  })
) {
  static readonly decodeEffect = S.decodeEffect(S.fromJsonString(this))
}

/** A tool's answer: the text of its one content block. */
class ToolAnswer extends S.Opaque<ToolAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    result: S.Struct({
      content: S.Array(
        S.Struct({ text: S.String.annotateKey({ description: "The tool's result, as JSON." }) })
      ).annotateKey({ description: "The content blocks." })
    }).annotateKey({ description: "The answer." })
  })
) {
  static readonly decodeEffect = S.decodeEffect(S.fromJsonString(this))
}

/** One JSON-RPC message posted to the MCP route, with the token given, and what the site's grant check and model saw. */
const posted = Effect.fnUntraced(function* (call: {
  readonly token: O.Option<string>
  readonly message: S.Json
}): Effect.fn.Return<
  {
    readonly status: number
    readonly text: string
    readonly asked: ReadonlyArray<KnowledgeNeed>
    readonly sent: ReadonlyArray<string>
  },
  CallFailed,
  Scope.Scope
> {
  const asked = yield* Ref.make<ReadonlyArray<KnowledgeNeed>>([])
  const sent = yield* Ref.make<ReadonlyArray<string>>([])
  const client = yield* siteClient({ routes: KnowledgeMcp, asked, sent })
  const body = yield* UnknownValue.FromJson.encodeEffect(call.message).pipe(
    Effect.mapError(() => CallFailed.make({ step: "encode" }))
  )
  const unsigned = HttpClientRequest.post(`http://site.test${knowledgeMcpPath}`).pipe(
    HttpClientRequest.bodyText(body, "application/json")
  )
  const request = O.match(call.token, {
    onNone: () => unsigned,
    onSome: (token) => HttpClientRequest.bearerToken(unsigned, token)
  })
  const response = yield* client.execute(request).pipe(Effect.mapError(() => CallFailed.make({ step: "handle" })))
  const text = yield* response.text.pipe(Effect.mapError(() => CallFailed.make({ step: "read" })))
  const askedNeeds = yield* Ref.get(asked)
  const sentLines = yield* Ref.get(sent)
  return { status: response.status, text, asked: askedNeeds, sent: sentLines }
})

/** One JSON-RPC call, numbered 1, to the MCP route. */
const called = (call: { readonly token: O.Option<string>; readonly method: string; readonly params: S.Json }) =>
  posted({ token: call.token, message: { jsonrpc: "2.0", id: 1, method: call.method, params: call.params } })

it.effect(
  "accepts the initialized notification after initialize with an empty 202, as MCP's HTTP transport asks",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailed, Scope.Scope> {
    const started = yield* called({ token: O.some(grantToken), method: "initialize", params: {} })
    expect(started.status).toBe(200)
    const initialized = yield* posted({
      token: O.some(grantToken),
      message: { jsonrpc: "2.0", method: "notifications/initialized" }
    })
    expect(initialized.status).toBe(202)
    expect(initialized.text).toBe("")
    expect(initialized.sent).toEqual([])
  }, Effect.scoped)
)

it.effect(
  "refuses a call with no grant, or a grant the check refuses, before anything is read",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailed, Scope.Scope> {
    const bare = yield* called({ token: O.none(), method: "tools/list", params: {} })
    expect(bare.status).toBe(401)
    expect(bare.sent).toEqual([])
    const forged = yield* called({ token: O.some("not-a-grant"), method: "tools/list", params: {} })
    expect(forged.status).toBe(401)
    expect(forged.asked).toEqual(["Read"])
    expect(forged.sent).toEqual([])
  }, Effect.scoped)
)

it.effect(
  "offers a granted agent GetWorkItem and ListMyProposals only, each marked read-only",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailed | S.SchemaError, Scope.Scope> {
    const listed = yield* called({ token: O.some(grantToken), method: "tools/list", params: {} })
    expect(listed.status).toBe(200)
    expect(listed.asked).toEqual(["Read"])
    const tools = (yield* ListedTools.decodeEffect(listed.text)).result.tools
    expect(
      A.sort(
        A.map(tools, (tool) => tool.name),
        Order.String
      )
    ).toEqual(["GetWorkItem", "ListMyProposals"])
    expect(A.every(tools, (tool) => tool.annotations.readOnlyHint)).toBe(true)
  }, Effect.scoped)
)

it.effect(
  "refuses a write tool asked by name and sends nothing",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailed | S.SchemaError, Scope.Scope> {
    const write = yield* called({
      token: O.some(grantToken),
      method: "tools/call",
      params: { name: "SubmitProposal", arguments: {} }
    })
    const refused = yield* RefusedCall.decodeEffect(write.text)
    expect(refused.error.code).toBe(-32601)
    expect(write.sent).toEqual([])
  }, Effect.scoped)
)

it.effect(
  "answers GetWorkItem and ListMyProposals as the granted agent",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailed | S.SchemaError, Scope.Scope> {
    const step = "goals/knowledge-surfaces#5"
    const read = yield* called({
      token: O.some(grantToken),
      method: "tools/call",
      params: {
        name: "GetWorkItem",
        arguments: { item: step, validAt: "2026-12-17T00:00:00.000Z", knownAt: "2026-12-17T00:00:00.000Z" }
      }
    })
    expect(read.sent).toEqual([`work-item ${step}`])
    const answered = yield* ToolAnswer.decodeEffect(read.text)
    const texts = A.map(answered.result.content, (block) => block.text)
    const answers = yield* S.decodeEffect(WorkItemAnswer.pipe(S.fromJsonString, S.Array))(texts)
    expect(answers).toEqual([notKnown])
    const mine = yield* called({
      token: O.some(grantToken),
      method: "tools/call",
      params: { name: "ListMyProposals", arguments: {} }
    })
    expect(mine.status).toBe(200)
    expect(mine.sent).toEqual(["my-proposals"])
  }, Effect.scoped)
)
