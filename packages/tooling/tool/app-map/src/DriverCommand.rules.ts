/**
 * Narrow target management before a mapping driver's commands enter the owned pipe.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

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
 * @category getters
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
  const id = params["browserContextId"]
  const context = known({ ids: input.contexts, id }).pipe(O.map((browserContextId) => ({ browserContextId })))
  if (method === "Target.disposeBrowserContext") return context
  // Downloads and new tabs may use the default context. Disposing it is never permitted.
  const destination: O.Option<S.JsonObject> = id === undefined ? O.some({}) : context
  if (method === "Browser.setDownloadBehavior")
    return O.map(destination, (fields) => Struct.assign(fields, { behavior: "deny" }))
  if (method !== "Target.createTarget") return walkArguments(input.command)
  if (params["url"] !== "about:blank") return O.none()
  return O.map(destination, (fields) => Struct.assign(fields, { url: "about:blank" }))
}

const drag = S.decodeUnknownOption(
  S.Struct({ data: S.Struct({ files: S.optionalKey(S.Array(S.String).check(S.isMaxLength(0))) }) })
)

const walkArguments = (command: DriverCommand): O.Option<S.JsonObject> => {
  const { method, params = {} } = command
  if (method === "Input.dispatchDragEvent" && O.isNone(drag(params))) return O.none()
  // The pinned driver does not use DevTools helper globals or reload-time script injection.
  if (method !== "Page.navigate")
    return O.some(R.filter(params, (_, key) => key !== "scriptToEvaluateOnLoad" && key !== "includeCommandLineAPI"))
  return navigation(params)
}

const navigation = (params: S.JsonObject): O.Option<S.JsonObject> => {
  const url = params["url"]
  if (url === "about:blank") return O.some(params)
  if (!P.isString(url)) return O.none()
  const parsed = URL.parse(url)
  if (parsed === null || !A.contains(["http:", "https:"], parsed.protocol)) return O.none()
  return O.some(Struct.assign(params, { url: parsed.href }))
}
