/**
 * Give the relay its own flattened CDP subtree on Playwright's existing Chrome pipe.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import type { BrowserContext } from "playwright-core"

import { DocumentTargetType, TargetAttached, TargetDetached } from "./BrowserGuard.schema.ts"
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
  readonly emit: (message: S.JsonObject) => void
  readonly refuse: () => void
}

const routing = (bridge: Bridge) => {
  const children = MutableHashMap.empty<string, Child>()
  const contexts: Array<string> = []
  const drop = (id: string) => {
    const child = MutableHashMap.get(children, id)
    if (O.isNone(child)) return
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
    bridge.emit({ method, params, ...address(input.sessionId) })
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
    if (O.isNone(session) || O.isNone(params)) return Effect.sync(bridge.refuse)
    return issue({ session: session.value, command, params: params.value }).pipe(
      Effect.map((reply) => {
        if (command.method === "Target.createBrowserContext" && P.isString(reply["browserContextId"])) {
          contexts.push(reply["browserContextId"])
        }
        return { result: reply }
      }),
      Effect.orElseSucceed(() => ({
        error: { code: -32000, message: "Chrome could not complete the driver command" }
      })),
      Effect.tap((reply) =>
        Effect.sync(() => bridge.emit({ id: command.id, ...address(command.sessionId), ...reply }))
      ),
      Effect.asVoid
    )
  }
  return { receive, forward, dispose: () => A.forEach(A.fromIterable(MutableHashMap.keys(children)), drop) }
}

const address = (sessionId: string | undefined): S.JsonObject => (sessionId === undefined ? {} : { sessionId })

const issue = (input: { readonly session: object; readonly command: DriverCommand; readonly params: S.JsonObject }) =>
  Effect.try({
    try: () => call({ owner: input.session, key: "send", args: [input.command.method, input.params] }),
    catch: () => unavailable
  }).pipe(
    Effect.filterOrFail(P.isPromiseLike, () => unavailable),
    Effect.flatMap((pending) => Effect.tryPromise({ try: () => pending, catch: () => unavailable })),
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
