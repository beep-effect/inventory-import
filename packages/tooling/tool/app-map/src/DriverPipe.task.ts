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

import type { BrowserContext } from "playwright-core"

import { DocumentTargetType, EvaluatedFlag, TargetAttached, TargetDetached } from "./BrowserGuard.schema.ts"
import { guardIsolatedWorld } from "./BrowserGuard.task.ts"
import { driverArguments } from "./DriverCommand.rules.ts"
import type { DriverCommand } from "./DriverCommand.schema.ts"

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
const objectReply = S.is(S.JsonObject)
const unavailable = "Could not attach the recording driver to the browser pipe."

// Same server-side CRSession methods as BrowserGuard. Never look up an incoming id in Playwright's
// connection-wide session map: it contains the owner's sessions and the guard itself.
const call = (input: {
  readonly owner: object
  readonly key: string
  readonly args: ReadonlyArray<unknown>
}): unknown => Reflect.apply(Reflect.get(input.owner, input.key), input.owner, [...input.args])

const serverSession = (client: object) => {
  const connection: unknown = Reflect.get(client, "_connection")
  if (!P.isObject(connection)) return O.none<{ readonly root: object; readonly server: object }>()
  const server = call({ owner: connection, key: "toImpl", args: [client] })
  if (!P.isObject(server)) return O.none<{ readonly root: object; readonly server: object }>()
  const root: unknown = Reflect.get(server, "_session")
  return P.isObject(root) ? O.some({ root, server }) : O.none()
}

interface Bridge {
  readonly emit: (message: S.JsonObject, before?: Effect.Effect<boolean, string>) => void
  readonly refuse: (reason?: string) => void
}

const routing = (bridge: Bridge) => {
  const children = MutableHashMap.empty<string, Child>()
  const contexts: Array<string> = []
  // CRPage may finish work on an iframe after the detach event. Only ids from this connection qualify.
  const retired = MutableHashSet.empty<string>()
  const retiredPages = MutableHashSet.empty<string>()
  const drop = (id: string) => {
    const child = MutableHashMap.get(children, id)
    if (O.isNone(child)) return
    MutableHashSet.add(retired, id)
    if (child.value.page) MutableHashSet.add(retiredPages, child.value.targetId)
    MutableHashMap.remove(children, id)
    call({ owner: child.value.parent, key: "disposeChildSession", args: [id] })
  }
  const attach = (input: { readonly parent: object; readonly event: TargetAttached }): boolean => {
    const { targetInfo, sessionId } = input.event
    const document = page(targetInfo.type)
    // The filter excludes workers before Chrome creates a session. Never expose an unexpected one.
    if (!document && targetInfo.type !== "browser") return false
    const child = call({
      owner: input.parent,
      key: "createChildSession",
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
    const { method, params = {} } = input.event
    if (method === "Target.attachedToTarget") {
      const event = attached(params)
      if (O.isNone(event) || !attach({ parent: input.owner, event: event.value })) return bridge.refuse()
    }
    if (method === "Target.detachedFromTarget") {
      const event = detached(params)
      if (O.isNone(event)) return bridge.refuse()
      drop(event.value.sessionId)
    }
    const before =
      method === "Runtime.executionContextCreated" ? contextGuard({ session: input.owner, params }) : undefined
    bridge.emit({ method, params, ...address(input.sessionId) }, before)
  }
  const closed = (command: DriverCommand) => {
    const { method, params = {}, sessionId } = command
    if (sessionId !== undefined && MutableHashSet.has(retired, sessionId)) return sessionGone
    const id = params["sessionId"]
    if (method === "Target.detachFromTarget" && P.isString(id) && MutableHashSet.has(retired, id)) return sessionGone
    const target = params["targetId"]
    if (method !== "Target.attachToTarget" && method !== "Target.closeTarget") return undefined
    return P.isString(target) && MutableHashSet.has(retiredPages, target) ? targetGone : undefined
  }
  const forward = (input: { readonly command: DriverCommand; readonly root: object }) => {
    const { command, root } = input
    const session =
      command.sessionId === undefined
        ? O.some(root)
        : O.map(MutableHashMap.get(children, command.sessionId), (child) => child.session)
    const params = driverArguments({
      command,
      contexts,
      children: A.fromIterable(MutableHashMap.keys(children)),
      pages: A.filterMap(A.fromIterable(MutableHashMap.values(children)), (child) =>
        child.page ? O.some(child.targetId) : O.none()
      )
    })
    if (O.isNone(session) || O.isNone(params)) {
      const error = closed(command)
      if (error !== undefined && (O.isSome(session) || MutableHashSet.has(retired, command.sessionId ?? ""))) {
        return Effect.sync(() => bridge.emit({ id: command.id, ...address(command.sessionId), error }))
      }
      const reason =
        O.isSome(session) && !Str.startsWith("Target.")(command.method)
          ? "refused arguments for "
          : "unknown target or session for "
      return Effect.sync(() => bridge.refuse("The capture stopped because of " + reason + command.method))
    }
    const owner = session.value
    const args = command.method === "Page.addScriptToEvaluateOnNewDocument" ? guardScript(params.value) : params.value
    return issue({ session: owner, method: command.method, params: args }).pipe(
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
        Effect.sync(() => {
          const before =
            command.method === "Page.createIsolatedWorld" && "result" in reply
              ? install({ session: owner, contextId: reply.result["executionContextId"] })
              : undefined
          bridge.emit({ id: command.id, ...address(command.sessionId), ...reply }, before)
        })
      ),
      Effect.asVoid
    )
  }
  return { receive, forward, dispose: () => A.forEach(A.fromIterable(MutableHashMap.keys(children)), drop) }
}

const address = (sessionId: string | undefined): S.JsonObject => (sessionId === undefined ? {} : { sessionId })

const sessionGone = { code: -32001, message: "Session with given id not found." }
const targetGone = { code: -32602, message: "No target with given id found" }

// CRSession wraps Chrome's protocol message. Playwright distinguishes a vanished frame by that text.
const chromeError = (cause: unknown) => {
  if (!(cause instanceof Error)) return unavailable
  return Str.replace(/^Protocol error [(][^)]+[)]: /, "")(cause.message)
}

const issue = (input: { readonly session: object; readonly method: string; readonly params: S.JsonObject }) =>
  Effect.try({
    try: () => call({ owner: input.session, key: "send", args: [input.method, input.params] }),
    catch: () => unavailable
  }).pipe(
    Effect.filterOrFail(P.isPromiseLike, () => unavailable),
    Effect.flatMap((pending) => Effect.tryPromise({ try: () => pending, catch: chromeError })),
    Effect.filterOrFail(objectReply, () => unavailable)
  )

// The driver installs its utility script before navigating. Keep the lock in the same script so
// its first statement runs only after verification, regardless of the order of CDP sessions.
const guardScript = (params: S.JsonObject): S.JsonObject => {
  const name = params["worldName"]
  const source = params["source"]
  return P.isString(name) && name.length > 0 && P.isString(source)
    ? { ...params, source: guardIsolatedWorld + ";\n" + source }
    : params
}

const created = S.decodeUnknownOption(
  S.Struct({
    context: S.Struct({ id: S.Int, auxData: S.Struct({ isDefault: S.Boolean }) })
  })
)
const verified = S.decodeUnknownOption(EvaluatedFlag)

const contextGuard = (input: { readonly session: object; readonly params: S.JsonObject }) => {
  const event = created(input.params)
  if (O.isNone(event)) return Effect.fail(unavailable)
  if (event.value.context.auxData.isDefault) return undefined
  return install({ session: input.session, contextId: event.value.context.id })
}

const install = (input: { readonly session: object; readonly contextId: S.Json | undefined }) => {
  if (!P.isNumber(input.contextId)) return Effect.fail(unavailable)
  return issue({
    session: input.session,
    method: "Runtime.evaluate",
    params: { expression: guardIsolatedWorld, contextId: input.contextId, returnByValue: true }
  }).pipe(
    Effect.flatMap((answer) =>
      O.exists(verified(answer), (flag) => flag.result.value) ? Effect.succeed(true) : Effect.fail(unavailable)
    ),
    // A navigation can destroy the realm before the evaluation. Discard its id in that case.
    Effect.catchIf(
      (message) => /Cannot find context with specified id|Execution context was destroyed|session closed/.test(message),
      () => Effect.succeed(false)
    )
  )
}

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
    (opened) => Effect.tryPromise({ try: () => opened.detach(), catch: () => unavailable }).pipe(Effect.ignore)
  )
  const { root, server } = yield* Effect.try({ try: () => serverSession(client), catch: () => unavailable }).pipe(
    Effect.flatMap(Effect.fromOption),
    Effect.mapError(() => unavailable)
  )
  const route = routing(input)
  const listener = (event: PipeEvent) => route.receive({ owner: root, event })
  yield* Effect.try({
    try: () => call({ owner: server, key: "on", args: ["event", listener] }),
    catch: () => unavailable
  })
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      call({ owner: server, key: "off", args: ["event", listener] })
      route.dispose()
    })
  )
  return (command: DriverCommand) => route.forward({ root, command })
})
