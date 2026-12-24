/**
 * Narrow target management before a mapping driver's commands enter the owned pipe.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import type { DriverCommand } from "./DriverCommand.schema.ts"

// A driver's root and every child use the same positive filter. The owner alone handles worker startup.
// No worker attachment reaches CRSession.detach, which would resume the worker before detaching.
const pagesOnly = {
  autoAttach: true,
  flatten: true,
  waitForDebuggerOnStart: true,
  filter: [{ type: "page" }, { type: "iframe" }]
}

const known = (input: { readonly ids: ReadonlyArray<string>; readonly id: S.Json | undefined }) =>
  P.isString(input.id) && A.contains(input.ids, input.id) ? O.some(input.id) : O.none<string>()

/**
 * The arguments the relay may forward, or none for a target outside the driver's page sessions.
 *
 * @category filtering
 */
export const driverArguments = (input: {
  readonly command: DriverCommand
  readonly pages: ReadonlyArray<string>
  readonly children: ReadonlyArray<string>
  readonly contexts: ReadonlyArray<string>
}): O.Option<S.JsonObject> => {
  const { method, params = {} } = input.command
  if (method === "Target.setAutoAttach") return O.some(pagesOnly)
  if (method === "Target.createBrowserContext") return O.some({ disposeOnDetach: true })
  if (method === "Target.getTargetInfo") return O.some({})
  if (method === "Target.detachFromTarget") {
    return O.map(known({ ids: input.children, id: params["sessionId"] }), (sessionId) => ({ sessionId }))
  }
  if (method === "Target.attachToTarget" || method === "Target.closeTarget") {
    return O.map(known({ ids: input.pages, id: params["targetId"] }), (targetId): S.JsonObject =>
      method === "Target.attachToTarget" ? { targetId, flatten: true } : { targetId }
    )
  }
  return contextArguments({ command: input.command, contexts: input.contexts })
}

const contextArguments = (input: {
  readonly command: DriverCommand
  readonly contexts: ReadonlyArray<string>
}): O.Option<S.JsonObject> => {
  const { method, params = {} } = input.command
  const browserContextId = params["browserContextId"]
  if (method === "Browser.setDownloadBehavior") {
    if (browserContextId === undefined) return O.some({ behavior: "deny" })
    return O.map(known({ ids: input.contexts, id: browserContextId }), (id) => ({
      browserContextId: id,
      behavior: "deny"
    }))
  }
  if (method === "Target.disposeBrowserContext") {
    return O.map(known({ ids: input.contexts, id: browserContextId }), (id) => ({ browserContextId: id }))
  }
  if (method !== "Target.createTarget") return walkArguments(input.command)
  if (params["url"] !== "about:blank") return O.none()
  if (browserContextId === undefined) return O.some({ url: "about:blank" })
  return O.map(known({ ids: input.contexts, id: browserContextId }), (id) => ({
    url: "about:blank",
    browserContextId: id
  }))
}

const drag = S.decodeUnknownOption(
  S.Struct({ data: S.Struct({ files: S.optionalKey(S.Array(S.String).check(S.isMaxLength(0))) }) })
)

const walkArguments = (command: DriverCommand): O.Option<S.JsonObject> => {
  const { method, params = {} } = command
  if (method === "Input.dispatchDragEvent" && O.isNone(drag(params))) return O.none()
  if (method !== "Page.navigate") return O.some(params)
  const url = params["url"]
  if (url === "about:blank") return O.some(params)
  if (!P.isString(url)) return O.none()
  const parsed = URL.parse(url)
  if (parsed === null || !A.contains(["http:", "https:"], parsed.protocol)) return O.none()
  return O.some({ ...params, url: parsed.href })
}
