/**
 * The tell uses T3's MCP queue and sends directly through the message tool. The CLI's thread send command
 * can turn a message into an answer to a question that arrived after the last read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as McpClient from "effect/ai/McpClient"
import * as McpProtocol from "effect/ai/McpProtocol"
import * as McpSchema from "effect/ai/McpSchema"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { runT3 } from "./T3Cli.task.ts"
import { ThreadSendFailed } from "./Wake.errors.ts"

class QueuePage extends S.Opaque<QueuePage, { readonly brand: unique symbol }>()(
  S.Struct({
    items: S.Array(
      S.Struct({
        queuedRunId: S.NonEmptyString.annotateKey({ description: "The run to cancel" }),
        text: S.String.annotateKey({ description: "The start of the queued message" })
      })
    ).annotateKey({ description: "Queued messages in send order" }),
    nextCursor: S.OptionFromNullOr(S.Int).annotateKey({ description: "The next page, if any" })
  }).pipe($I.annotate("QueuePage", { description: "One page of T3's queue" }))
) {}

class ThreadStatus extends S.Opaque<ThreadStatus, { readonly brand: unique symbol }>()(
  S.Struct({
    thread: S.Struct({
      pendingQuestionRequestIds: S.Array(S.String).pipe(
        S.annotateKey({ description: "Questions still open for the operator" }),
        S.OptionFromOptionalKey
      ),
      pendingRequestCount: S.Int.annotateKey({ description: "Requests still awaiting a response" }),
      status: S.String.annotateKey({ description: "The thread's latest run state" })
    }).annotateKey({ description: "The owner thread" })
  }).pipe($I.annotate("ThreadStatus", { description: "Whether T3 is waiting for the operator" }))
) {}

class Receipt extends S.Opaque<Receipt, { readonly brand: unique symbol }>()(
  S.Struct({
    delivery: S.NonEmptyString.annotateKey({ description: "How T3 accepted the message" }),
    runId: S.NonEmptyString.annotateKey({ description: "The run that received it" })
  }).pipe($I.annotate("Receipt", { description: "T3's delivery receipt" }))
) {}

const refused = (said: string) => ThreadSendFailed.make({ said })

/** Read all pages before cancelling anything, since a cancellation changes later offsets. */
const messages = Effect.fn("TellQueue.messages")(function* ({
  client,
  threadId,
  cursor
}: {
  readonly client: McpClient.McpClient
  readonly threadId: string
  readonly cursor: number
}): Effect.fn.Return<QueuePage["items"], ThreadSendFailed> {
  const page = yield* client
    .callTool({
      tool: queueTool,
      arguments: { action: "list", threadId, cursor, limit: 100 },
      schema: QueuePage
    })
    .pipe(Effect.mapError(() => refused("Could not read the T3 queue")))
  if (O.isNone(page.nextCursor)) return page.items
  if (page.nextCursor.value <= cursor) return yield* refused("T3 returned an invalid queue cursor")
  const rest = yield* messages({ client, threadId, cursor: page.nextCursor.value })
  return A.appendAll(page.items, rest)
})

const queueTool = McpSchema.Tool.make({ name: "t3_queue", inputSchema: { type: "object" } })
const readTool = McpSchema.Tool.make({ name: "t3_thread_read", inputSchema: { type: "object" } })
const sendTool = McpSchema.Tool.make({ name: "t3_thread_send", inputSchema: { type: "object" } })

/**
 * A connection lasts for one delivery, including its last check of the pull request.
 *
 * @category services
 */
export interface TellQueueShape {
  readonly connect: Effect.Effect<
    {
      readonly list: (threadId: string) => Effect.Effect<QueuePage["items"], ThreadSendFailed>
      readonly cancel: (request: {
        readonly threadId: string
        readonly queuedRunId: string
      }) => Effect.Effect<void, ThreadSendFailed>
      readonly waiting: (threadId: string) => Effect.Effect<boolean, ThreadSendFailed>
      readonly send: (post: {
        readonly threadId: string
        readonly message: string
      }) => Effect.Effect<boolean, ThreadSendFailed>
    },
    ThreadSendFailed,
    Scope.Scope
  >
}

const openQueue = Effect.fn("TellQueue.connect")(function* (): Effect.fn.Return<
  Effect.Success<TellQueueShape["connect"]>,
  ThreadSendFailed,
  Repo | HttpClient.HttpClient | Scope.Scope
> {
  const url = yield* runT3({ args: ["mcp", "url"], stdin: "", failed: refused })
  const configured = yield* Config.option(Config.Redacted("T3CODE_MCP_TOKEN")).pipe(
    Effect.mapError(() => refused("Could not read the T3 MCP credential"))
  )
  const token = O.isSome(configured)
    ? configured.value
    : yield* runT3({
        args: [
          "auth",
          "session",
          "issue",
          "--subject",
          "mcp-client",
          "--scope",
          "orchestration:read",
          "--scope",
          "orchestration:operate",
          "--ttl",
          "1m",
          "--label",
          "beep orchestrator tell",
          "--token-only"
        ],
        stdin: "",
        failed: () => refused("Could not start a short-lived T3 MCP session")
      }).pipe(Effect.map(Str.trim), Effect.map(Redacted.make))
  const http = yield* HttpClient.HttpClient
  const transport = yield* McpClient.http({
    url: Str.trim(url),
    protocol: McpProtocol.v2025_06_18
  }).pipe(
    Effect.provideService(HttpClient.HttpClient, HttpClient.mapRequest(http, HttpClientRequest.bearerToken(token))),
    Effect.mapError(() => refused("Could not open the T3 transport"))
  )
  const client = yield* McpClient.make({ name: "beep", version: "1", timeout: "10 seconds" }).pipe(
    Effect.provideService(McpClient.Transport, transport),
    Effect.mapError(() => refused("Could not connect to T3 MCP"))
  )
  const cancel: Effect.Success<TellQueueShape["connect"]>["cancel"] = ({ threadId, queuedRunId }) =>
    client
      .callTool({
        tool: queueTool,
        arguments: { action: "cancel", threadId, queuedRunId },
        schema: S.Unknown
      })
      .pipe(
        Effect.asVoid,
        Effect.mapError(() => refused("Could not cancel the queued tell"))
      )
  return {
    list: (threadId) => messages({ client, threadId, cursor: 0 }),
    cancel,
    waiting: (threadId) =>
      client
        .callTool({
          tool: readTool,
          arguments: { threadId, limit: 1, runLimit: 1 },
          schema: ThreadStatus
        })
        .pipe(
          Effect.mapBoth({
            onSuccess: ({ thread }) =>
              O.exists(thread.pendingQuestionRequestIds, A.isReadonlyArrayNonEmpty) ||
              thread.pendingRequestCount > 0 ||
              Str.Equivalence(thread.status, "waiting"),
            onFailure: () => refused("Could not read pending T3 requests")
          })
        ),
    send: ({ threadId, message }) =>
      client
        .callTool({
          tool: sendTool,
          arguments: { threadId, message, mode: "auto" },
          schema: Receipt
        })
        .pipe(
          Effect.mapError(() => refused("T3 refused the tell")),
          Effect.flatMap((receipt) =>
            Str.Equivalence(receipt.delivery, "queued")
              ? cancel({ threadId, queuedRunId: receipt.runId }).pipe(Effect.as(false))
              : Effect.succeed(true)
          )
        )
  }
})

/**
 * Access to the owner's T3 queue without answering an operator question.
 *
 * @category services
 */
export class TellQueue extends Context.Service<TellQueue, TellQueueShape>()($I.id("TellQueue")) {
  static readonly layer = Layer.effect(
    TellQueue,
    Effect.gen(function* () {
      const repo = yield* Repo
      const http = yield* HttpClient.HttpClient
      const connect: TellQueueShape["connect"] = openQueue().pipe(
        Effect.provideService(Repo, repo),
        Effect.provideService(HttpClient.HttpClient, http)
      )
      return TellQueue.of({ connect })
    })
  ).pipe(Layer.provide(FetchHttpClient.layer))
}
