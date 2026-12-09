/**
 * What the browser-wide guard does with a target attached to it, as pure rules over the DevTools protocol's report.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { AttachedTarget, TargetAttached } from "./BrowserGuard.schema.ts"
import { DocumentTargetType, WorkerTargetType } from "./BrowserGuard.schema.ts"

const isWorker = S.is(WorkerTargetType)
const isDocument = S.is(DocumentTargetType)

/**
 * Whether a target loads a page's document or runs a worker's script: the targets the guard holds
 *
 * **Details**
 *
 * Any other target is Chrome's own interface (an omnibox popup, a tab strip), which loads nothing of the mapped app.
 *
 * **Example** (A service worker is guarded, a tab strip is not)
 *
 * ```ts
 * import { isGuardedTarget } from "./AttachedTarget.rules.ts"
 *
 * isGuardedTarget("service_worker") // => true
 * isGuardedTarget("tab") // => false
 * ```
 *
 * @category predicates
 */
export const isGuardedTarget = (type: string): boolean => isDocument(type) || isWorker(type)

/**
 * Whether a target is the named startup page, still blank, which the guard replaces instead of setting it up
 *
 * **Example** (The blank startup page is replaced)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { isStartupReplacement } from "./AttachedTarget.rules.ts"
 *
 * isStartupReplacement({ target: { targetId: "T1", type: "page", url: "about:blank" }, startup: O.some("T1") })
 * // => true
 * ```
 *
 * @category predicates
 */
export const isStartupReplacement = (input: {
  readonly target: Pick<AttachedTarget, "targetId" | "url">
  readonly startup: O.Option<string>
}): boolean => O.contains(input.startup, input.target.targetId) && input.target.url === "about:blank"

/**
 * Whether a held kind of target already ran before the guard attached to it: it did not wait to be resumed
 *
 * **Details**
 *
 * The startup page the guard replaces is never counted. Such a target may already have sent, so the browser is closed.
 *
 * **Example** (A page that did not wait)
 *
 * ```ts
 * import { ranUnheld } from "./AttachedTarget.rules.ts"
 *
 * ranUnheld({ waitingForDebugger: false, type: "page", replaced: false }) // => true
 * ```
 *
 * @category predicates
 */
export const ranUnheld = (input: {
  readonly waitingForDebugger: TargetAttached["waitingForDebugger"]
  readonly type: string
  readonly replaced: boolean
}): boolean => !input.waitingForDebugger && !input.replaced && isGuardedTarget(input.type)

/**
 * Whether a held kind of target sits in a browser context the guard was not given, or in none it can name
 *
 * **Details**
 *
 * Such a target is closed before it runs: no socket guard covers it, and its context may never have been offline.
 *
 * **Example** (A page of another context)
 *
 * ```ts
 * import { outsideGivenContexts } from "./AttachedTarget.rules.ts"
 *
 * outsideGivenContexts({ target: { type: "page", browserContextId: "B" }, allowed: ["A"] }) // => true
 * ```
 *
 * @category predicates
 */
export const outsideGivenContexts = (input: {
  readonly target: Pick<AttachedTarget, "type" | "browserContextId">
  readonly allowed: ReadonlyArray<string>
}): boolean => {
  const { type, browserContextId } = input.target
  return isGuardedTarget(type) && (browserContextId === undefined || !A.contains(input.allowed, browserContextId))
}

/**
 * Why the startup page cannot be replaced, when it navigated, framed a child, or kept its sockets
 *
 * **Example** (A startup page that navigated)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { startupRefusal } from "./AttachedTarget.rules.ts"
 *
 * O.isSome(startupRefusal({ url: "about:blank", navigated: true, framed: false, socketsRefused: true })) // => true
 * ```
 *
 * @category getters
 */
export const startupRefusal = (input: {
  readonly url: string
  readonly navigated: boolean
  readonly framed: boolean
  readonly socketsRefused: boolean
}): O.Option<string> => {
  const why = input.navigated
    ? O.some(" that navigated")
    : input.framed
      ? O.some(" with a child frame")
      : input.socketsRefused
        ? O.none()
        : O.some(" whose sockets were not refused")
  return O.map(
    why,
    (reason) =>
      "The guard installs before any page or worker, and the browser already has page " +
      input.url +
      reason +
      "; it was not installed, and the browser was closed"
  )
}
