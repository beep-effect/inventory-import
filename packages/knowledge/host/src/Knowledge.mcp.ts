/**
 * The read-only knowledge MCP route on the site Worker, beside the items one: an agent with a `knowledge:read` grant
 * asks over JSON-RPC for one step's published answer (`GetWorkItem`) or a page of its own proposals
 * (`ListMyProposals`). The one thing not to break: it offers no write tool, and a call with no grant is refused before
 * anything is read.
 *
 * **Details**
 *
 * decision: 2026-12-17-knowledge-routes-mount-on-the-site-worker
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Headers from "effect/http/Headers"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { Invariant } from "@inventory/kernel/Invariant"
import { McpCall, McpNotification } from "@inventory/kernel/McpCall"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { KnowledgeRefused, refusalStatus } from "@inventory/knowledge-contract/Knowledge.rejection"
import { KnowledgeCredentials } from "@inventory/knowledge-contract/KnowledgeCredentials.port"
import { GetWorkItemInput } from "@inventory/knowledge-contract/values/GetWorkItemInput.value"
import type { KnowledgeCaller } from "@inventory/knowledge-contract/values/KnowledgeCaller.value"
import { ListMyProposalsInput } from "@inventory/knowledge-contract/values/ListMyProposalsInput.value"
import { WorkItemAnswer } from "@inventory/knowledge-contract/values/WorkItemAnswer.value"
import { KnowledgeCommands } from "@inventory/knowledge-domain/WorkItem/KnowledgeCommands.port"
import { NotPermitted } from "@inventory/knowledge-domain/WorkItem/WorkItem.rejection"
import { MyProposalPage } from "@inventory/knowledge-domain/WorkItem/values/MyProposalPage.value"

import { $I } from "./internal/identity.ts"

/**
 * Where the knowledge MCP route answers: `POST /knowledge/mcp`.
 *
 * @category constants
 */
export const knowledgeMcpPath = "/knowledge/mcp"

/**
 * The tools the knowledge MCP route offers: the two reads, and no write
 *
 * **Details**
 *
 * A proposal is sent through the CLI's `propose`, never through MCP.
 *
 * @see {@link KnowledgeTool.Encoded} for the tool names an MCP client sends.
 * @category models
 */
export const KnowledgeTool = LiteralKit(["GetWorkItem", "ListMyProposals"]).pipe(
  $I.annotate("KnowledgeTool", { description: "The tools the knowledge MCP route offers: the two reads, and no write" })
)
export type KnowledgeTool = typeof KnowledgeTool.Type
export declare namespace KnowledgeTool {
  /**
   * `KnowledgeTool` encodes as `"GetWorkItem"` or `"ListMyProposals"`.
   *
   * @see {@link KnowledgeTool} for the schema that reads a tool's name into one of the two reads.
   * @category models
   */
  export type Encoded = "GetWorkItem" | "ListMyProposals"
}

// literal-case: MCP's own method names, as a client sends them
const McpMethod = LiteralKit(["initialize", "tools/list", "tools/call"]).pipe(
  $I.annotate("McpMethod", { description: "An MCP method the knowledge route answers" })
)

const protocolVersion = "2025-06-18"

const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }

const tools = [
  {
    name: KnowledgeTool.Enum.GetWorkItem,
    description:
      "What is published about one goal step, as known at one time: Blocked or Cleared with its reason, or that nothing is known.",
    inputSchema: {
      type: "object",
      properties: {
        item: { type: "string", description: "The step, as goals/<slug>#<step>" },
        validAt: { type: "string", format: "date-time", description: "The time the question concerns" },
        knownAt: { type: "string", format: "date-time", description: "The latest recording time to admit" }
      },
      required: ["item", "validAt", "knownAt"]
    },
    annotations: readOnly
  },
  {
    name: KnowledgeTool.Enum.ListMyProposals,
    description: "A page of the claims this agent proposed, each with its review outcome, and the next page's cursor.",
    inputSchema: {
      type: "object",
      properties: { after: { type: "string", description: "The cursor a previous page answered" } }
    },
    annotations: readOnly
  }
]

/**
 * A JSON-RPC reply, answered with `status`: its `result`, or its `error` with a code and a message.
 */
const replied = (reply: {
  readonly id: McpCall["id"]
  readonly outcome:
    | { readonly result: unknown }
    | { readonly error: { readonly code: number; readonly message: string } }
  readonly status: number
}): HttpServerResponse.HttpServerResponse =>
  HttpServerResponse.jsonUnsafe({ jsonrpc: "2.0", id: reply.id, ...reply.outcome }, { status: reply.status })

/** A tool's result: its answer as one block of JSON text. */
const toolResult = (text: string) => ({ result: { content: [{ type: "text", text }] } })

/** What a read the model refused answers. */
const unread = (reply: {
  readonly id: McpCall["id"]
  readonly failure: NotPermitted | StorageUnavailable
}): HttpServerResponse.HttpServerResponse =>
  NotPermitted.is(reply.failure)
    ? replied({
        id: reply.id,
        outcome: { error: { code: -32001, message: "This grant may not read that." } },
        status: 200
      })
    : replied({
        id: reply.id,
        outcome: { error: { code: -32603, message: "The knowledge model could not be reached." } },
        status: 200
      })

const unreadableArguments = (id: McpCall["id"]): HttpServerResponse.HttpServerResponse =>
  replied({ id, outcome: { error: { code: -32602, message: "The tool's arguments could not be read." } }, status: 200 })

/**
 * One read tool: the arguments it decodes, the model's read it sends them to, and the answer it encodes as the tool's
 * text. Arguments that do not decode and a read the model refused are answered as JSON-RPC errors.
 */
const reading = <In extends S.ConstraintDecoder<unknown>, A, AE>(tool: {
  readonly name: KnowledgeTool
  readonly input: In
  readonly answer: S.Codec<A, AE>
  readonly read: (read: {
    readonly caller: KnowledgeCaller
    readonly input: In["Type"]
  }) => Effect.Effect<A, NotPermitted | StorageUnavailable, KnowledgeCommands>
}) => {
  const answerText = S.fromJsonString(tool.answer).pipe(
    withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
  )
  return Effect.fn("KnowledgeMcp.reading")(function* (call: {
    readonly id: McpCall["id"]
    readonly caller: KnowledgeCaller
    readonly arguments: unknown
  }): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never, KnowledgeCommands> {
    const input = yield* S.decodeUnknownEffect(tool.input)(call.arguments).pipe(Effect.option)
    if (O.isNone(input)) return unreadableArguments(call.id)
    const answer = yield* tool.read({ caller: call.caller, input: input.value }).pipe(Effect.result)
    if (Result.isFailure(answer)) return unread({ id: call.id, failure: answer.failure })
    const text = yield* answerText
      .encodeEffect(answer.success)
      .pipe(
        Effect.catchTag("SchemaError", () =>
          Effect.die(Invariant.make({ message: `The ${tool.name} tool's answer did not encode as JSON` }))
        )
      )
    return replied({ id: call.id, outcome: toolResult(text), status: 200 })
  })
}

/** `GetWorkItem`: what is published about one step, as known at one time. */
const workItem = reading({
  name: KnowledgeTool.Enum.GetWorkItem,
  input: GetWorkItemInput,
  answer: WorkItemAnswer,
  read: (read) => KnowledgeCommands.pipe(Effect.flatMap((commands) => commands.workItem(read)))
})

/** `ListMyProposals`: a page of the caller's own proposals. */
const myProposals = reading({
  name: KnowledgeTool.Enum.ListMyProposals,
  input: ListMyProposalsInput,
  answer: MyProposalPage,
  read: (read) => KnowledgeCommands.pipe(Effect.flatMap((commands) => commands.myProposals(read)))
})

const toolCall = Effect.fn("KnowledgeMcp.toolCall")(function* (call: {
  readonly rpc: McpCall
  readonly caller: KnowledgeCaller
}): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never, KnowledgeCommands> {
  const id = call.rpc.id
  const asked = O.flatMap(call.rpc.params, (params) =>
    params.name.pipe(
      O.flatMap(S.decodeUnknownOption(KnowledgeTool)),
      O.map((tool) => ({ tool, arguments: params.arguments }))
    )
  )
  if (O.isNone(asked))
    return replied({ id, outcome: { error: { code: -32601, message: "That tool is not available." } }, status: 200 })
  const read = { id, caller: call.caller, arguments: asked.value.arguments }
  return yield* KnowledgeTool.match(asked.value.tool, {
    GetWorkItem: () => workItem(read),
    ListMyProposals: () => myProposals(read)
  })
})

const dispatch = Effect.fn("KnowledgeMcp.dispatch")(function* (call: {
  readonly rpc: McpCall
  readonly caller: KnowledgeCaller
}): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never, KnowledgeCommands> {
  const id = call.rpc.id
  const method = S.decodeUnknownOption(McpMethod)(call.rpc.method)
  if (O.isNone(method))
    return replied({ id, outcome: { error: { code: -32601, message: "That method is not available." } }, status: 200 })
  return yield* McpMethod.match(method.value, {
    initialize: () =>
      Effect.succeed(
        replied({
          id,
          outcome: {
            result: {
              protocolVersion,
              capabilities: { tools: {} },
              serverInfo: { name: "knowledge", version: "0.0.0" }
            }
          },
          status: 200
        })
      ),
    "tools/list": () => Effect.succeed(replied({ id, outcome: { result: { tools } }, status: 200 })),
    "tools/call": () => toolCall(call)
  })
})

/** What a grant the check refused answers: the refusal's own status, or 503 when the check could not run. */
const refusedGrant = (failure: KnowledgeRefused | StorageUnavailable): HttpServerResponse.HttpServerResponse =>
  KnowledgeRefused.is(failure)
    ? replied({
        id: null,
        outcome: { error: { code: -32001, message: `This call was refused: ${failure.reason}.` } },
        status: refusalStatus(failure.reason)
      })
    : replied({
        id: null,
        outcome: { error: { code: -32603, message: "The grant could not be checked." } },
        status: 503
      })

/** What a notification is answered: an empty 202, with no JSON-RPC reply. */
const accepted = HttpServerResponse.empty({ status: 202 })

const noGrant = HttpServerResponse.jsonUnsafe(
  { jsonrpc: "2.0", id: null, error: { code: -32001, message: "This call needs a grant." } },
  { status: 401, headers: { "www-authenticate": "Bearer" } }
)

const answerMcp = Effect.fn("KnowledgeMcp.call")(function* (): Effect.fn.Return<
  HttpServerResponse.HttpServerResponse,
  never,
  KnowledgeCredentials | KnowledgeCommands | HttpServerRequest.HttpServerRequest
> {
  const request = yield* HttpServerRequest.HttpServerRequest
  if (O.isNone(Headers.get(request.headers, "authorization"))) return noGrant
  const credentials = yield* KnowledgeCredentials
  const caller = yield* credentials.identify({ headers: request.headers, need: "Read" }).pipe(Effect.result)
  if (Result.isFailure(caller)) return refusedGrant(caller.failure)
  const body = yield* request.json.pipe(Effect.option)
  // A notification has no id and wants no reply: MCP's HTTP transport accepts it with an empty 202.
  if (body.pipe(O.flatMap(S.decodeUnknownOption(McpNotification)), O.isSome)) return accepted
  const rpc = body.pipe(O.flatMap(S.decodeUnknownOption(McpCall)))
  if (O.isNone(rpc))
    return replied({
      id: null,
      outcome: { error: { code: -32600, message: "The call could not be read." } },
      status: 400
    })
  return yield* dispatch({ rpc: rpc.value, caller: caller.success })
})

/**
 * The knowledge MCP route, mounted on a router: `POST` on {@link knowledgeMcpPath}.
 *
 * **When to use**
 *
 * Where the site Worker serves the knowledge routes, beside the items MCP route, with a `KnowledgeCredentials` and a
 * `KnowledgeCommands` in the layer.
 *
 * **Details**
 *
 * Every call needs a bearer grant with the `knowledge:read` scope: one with no `Authorization` header is answered 401
 * before anything is read, and one the grant check refuses is answered with the refusal's status. A granted agent is
 * offered `GetWorkItem` and `ListMyProposals`, each marked read-only, and each answers as that agent; any other tool
 * name is answered "That tool is not available." and nothing is sent.
 *
 * **Gotchas**
 *
 * A person's session is not a grant here: the route reads only the `Authorization` header.
 *
 * @category layers
 */
export const KnowledgeMcp = HttpRouter.use(
  Effect.fn("KnowledgeMcp.mount")(function* (
    router: HttpRouter.HttpRouter
  ): Effect.fn.Return<void, never, KnowledgeCredentials | KnowledgeCommands> {
    const context = yield* Effect.context<KnowledgeCredentials | KnowledgeCommands>()
    yield* router.add(
      "POST",
      knowledgeMcpPath,
      Effect.suspend(() => answerMcp().pipe(Effect.provideContext(context)))
    )
  })
)
