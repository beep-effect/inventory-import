/**
 * Give the relay its own flattened CDP subtree on Playwright's existing Chrome pipe.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { BrowserContext } from "playwright-core"

import { DocumentTargetType, TargetAttached, TargetDetached } from "./BrowserGuard.schema.ts"
import { driverArguments } from "./DriverCommand.rules.ts"
import type { DriverCommand } from "./DriverCommand.schema.ts"
import { call, liveImplementation, send } from "./internal/cdp.ts"

interface PipeEvent {
  readonly method: string
  readonly params: S.JsonObject
}

interface Child {
  readonly targetId: string
  readonly page: boolean
  readonly session: object
  readonly parent: object
}

const attached = S.decodeUnknownOption(TargetAttached)
const detached = S.decodeUnknownOption(TargetDetached)
const page = S.is(DocumentTargetType)
// literal-case: the browser target type reported by Chrome
const browserTarget = S.is(S.Literal("browser"))
const objectReply = S.is(S.JsonObject)
const unavailable = "Could not attach the recording driver to the browser pipe."

// Only the guard may recover the captured implementation of a locked test worker. The relay
// requires an unlocked recording client, and sees only the subtree of its own browser session.
const serverSession = (client: object) => {
  const server = liveImplementation(client)
  if (!P.isObject(server)) return O.none<{ readonly root: object; readonly server: object }>()
  const root: unknown = Reflect.get(server, "_session")
  return P.isObject(root) ? O.some({ root, server }) : O.none()
}

interface Bridge {
  readonly emit: (message: S.JsonObject) => void
  readonly refuse: (reason?: string) => void
}

const routing = (bridge: Bridge) => {
  const children = MutableHashMap.empty<string, Child>()
  const contexts: Array<string> = []
  // CRPage may finish work on an iframe after the detach event. Only ids from this connection qualify.
  const retired = MutableHashSet.empty<string>()
  const retiredPages = MutableHashSet.empty<string>()
  const drop = (id: string): void => {
    const child = MutableHashMap.get(children, id)
    if (O.isNone(child)) return
    MutableHashSet.add(retired, id)
    if (child.value.page) MutableHashSet.add(retiredPages, child.value.targetId)
    MutableHashMap.remove(children, id)
    // A parent can disappear without a separate detach event for each nested frame.
    const descendants = children.pipe(
      A.fromIterable,
      A.filter(([, entry]) => entry.parent === child.value.session)
    )
    for (const [nested] of descendants) drop(nested)
    call({ session: child.value.parent, method: "disposeChildSession", args: [id] })
  }
  const attach = (input: { readonly parent: object; readonly event: TargetAttached }): boolean => {
    const { targetInfo, sessionId } = input.event
    const document = page(targetInfo.type)
    // The filter excludes workers before Chrome creates a session. Never expose an unexpected one.
    if (!document && !browserTarget(targetInfo.type)) return false
    const child = call({
      session: input.parent,
      method: "createChildSession",
      args: [
        sessionId,
        (method: string, params: S.JsonObject) => {
          const found = MutableHashMap.get(children, sessionId)
          if (O.isSome(found)) receive({ owner: found.value.session, sessionId, event: { method, params } })
        }
      ]
    })
    if (!P.isObject(child)) return false
    MutableHashMap.set(children, sessionId, {
      targetId: targetInfo.targetId,
      page: document,
      session: child,
      parent: input.parent
    })
    return true
  }
  const receive = (input: { readonly owner: object; readonly sessionId?: string; readonly event: PipeEvent }): void => {
    const { method, params } = input.event
    if (method === "Target.attachedToTarget") {
      const event = attached(params)
      if (O.isNone(event) || !attach({ parent: input.owner, event: event.value })) return bridge.refuse()
    }
    if (method === "Target.detachedFromTarget") {
      const event = detached(params)
      if (O.isNone(event)) return bridge.refuse()
      drop(event.value.sessionId)
    }
    bridge.emit(addressed({ message: { method, params }, sessionId: input.sessionId }))
  }
  const closed = (command: DriverCommand) => {
    const { method, params = {} } = command
    if (method === "Target.detachFromTarget") {
      const id = params["sessionId"]
      return P.isString(id) && MutableHashSet.has(retired, id) ? sessionGone : undefined
    }
    if (method !== "Target.attachToTarget" && method !== "Target.closeTarget") return undefined
    const target = params["targetId"]
    return P.isString(target) && MutableHashSet.has(retiredPages, target) ? targetGone : undefined
  }
  const rejected = (input: { readonly command: DriverCommand; readonly missing: boolean }) =>
    Effect.sync(() => {
      const { command, missing } = input
      const error = missing
        ? MutableHashSet.has(retired, command.sessionId ?? "")
          ? sessionGone
          : undefined
        : closed(command)
      if (error !== undefined)
        return bridge.emit(addressed({ message: { id: command.id, error }, sessionId: command.sessionId }))
      const reason =
        missing || Str.startsWith("Target.")(command.method)
          ? "unknown target or session for "
          : "refused arguments for "
      bridge.refuse("The capture stopped because of " + reason + command.method)
    })
  const forward = Effect.fnUntraced(function* (input: {
    readonly command: DriverCommand
    readonly root: object
  }): Effect.fn.Return<void> {
    const { command, root } = input
    const session =
      command.sessionId === undefined
        ? O.some(root)
        : MutableHashMap.get(children, command.sessionId).pipe(O.map((child) => child.session))
    const params = driverArguments({
      command,
      contexts,
      children: children.pipe(MutableHashMap.keys, A.fromIterable),
      pages: children.pipe(
        MutableHashMap.values,
        A.fromIterable,
        A.filter((child) => child.page),
        A.map((child) => child.targetId)
      )
    })
    if (O.isNone(session) || O.isNone(params)) return yield* rejected({ command, missing: O.isNone(session) })
    return yield* issue({ session: session.value, method: command.method, params: params.value }).pipe(
      Effect.map((reply) => {
        if (command.method === "Target.createBrowserContext" && P.isString(reply["browserContextId"])) {
          contexts.push(reply["browserContextId"])
        }
        return { result: reply }
      }),
      Effect.catch((message) => {
        if (message === unavailable) bridge.refuse()
        return Effect.succeed({ error: { code: -32000, message } })
      }),
      Effect.tap((reply) =>
        Effect.sync(() =>
          bridge.emit(addressed({ message: Struct.assign(reply, { id: command.id }), sessionId: command.sessionId }))
        )
      ),
      Effect.asVoid
    )
  })
  return { receive, forward, dispose: () => children.pipe(MutableHashMap.keys, A.fromIterable, A.forEach(drop)) }
}

const addressed = (input: { readonly message: S.JsonObject; readonly sessionId: string | undefined }): S.JsonObject =>
  input.sessionId === undefined ? input.message : Struct.assign(input.message, { sessionId: input.sessionId })

const sessionGone = { code: -32001, message: "Session with given id not found." }
const targetGone = { code: -32602, message: "No target with given id found" }

// CRSession wraps Chrome's protocol message. Playwright distinguishes a vanished frame by that text.
const chromeError = (cause: unknown) => {
  if (!(cause instanceof Error)) return unavailable
  return Str.replace(/^Protocol error [(][^)]+[)]: /, "")(cause.message)
}

const issue = (input: { readonly session: object; readonly method: string; readonly params: S.JsonObject }) =>
  send(Struct.assign(input, { failure: unavailable, onError: chromeError })).pipe(
    Effect.filterOrFail(objectReply, () => unavailable)
  )

/**
 * Attach one driver to the private pipe. Replies keep the driver's ids and events use only this subtree.
 *
 * @category programs
 */
export const driverPipe = Effect.fn("Map.driverPipe")(function* (
  input: Bridge & {
    readonly context: BrowserContext
  }
): Effect.fn.Return<(command: DriverCommand) => Effect.Effect<void>, string, Scope.Scope> {
  const browser = input.context.browser()
  if (browser === null) return yield* Effect.fail(unavailable)
  const client = yield* Effect.acquireRelease(
    Effect.tryPromise({ try: () => browser.newBrowserCDPSession(), catch: () => unavailable }),
    (opened) =>
      Effect.tryPromise({ try: () => opened.detach(), catch: () => unavailable }).pipe(
        Effect.ignore({ log: "Debug", message: "The driver session was already detached during relay shutdown" })
      )
  )
  const { root, server } = yield* Effect.try({ try: () => serverSession(client), catch: () => unavailable }).pipe(
    Effect.flatMap(Effect.fromOption),
    Effect.mapError(() => unavailable)
  )
  const route = routing(input)
  const listener = (event: PipeEvent) => route.receive({ owner: root, event })
  yield* Effect.try({
    try: () => call({ session: server, method: "on", args: ["event", listener] }),
    catch: () => unavailable
  })
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      call({ session: server, method: "off", args: ["event", listener] })
      route.dispose()
    })
  )
  return (command: DriverCommand) => route.forward({ root, command })
})
