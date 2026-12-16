/**
 * Build Playwright's admission filter before starting a HAR. An unclassified host contributes no entries.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Regex from "effect/RegExp"
import * as Str from "effect/String"

import type { Target } from "./Target.schema.ts"

/**
 * Match complete authorities and exclude sensitive route subtrees. Ignore hosts outside the request policy.
 * The browser supplies serialized URLs, so escapes in a path are withheld when their meaning is uncertain.
 *
 * @category constructors
 */
export const harUrlFilter = (target: Pick<Target, "hosts" | "denyPaths" | "capture">): O.Option<RegExp> => {
  const hosts = A.filter(
    target.capture.recordHosts ?? [],
    (host) => A.contains(target.hosts, host) && URL.parse("https://" + host)?.host === host
  )
  const paths = [...target.denyPaths, ...target.capture.denyRoutes]
  if (A.isReadonlyArrayEmpty(hosts) || A.contains(paths, "/")) return O.none()
  const authorities = A.join(A.map(hosts, Regex.escape), "|")
  const roots = A.map(paths, (path) => Regex.escape(Str.replace(path, /\/+$/, "")))
  const denied = A.isReadonlyArrayEmpty(roots) ? "" : "(?!(?:" + A.join(roots, "|") + ")(?:/|[?#]|$))"
  return O.some(
    new RegExp("^(?:https?|wss?)://(?:" + authorities + ")" + denied + "(?![^?#]*//)/(?![^?#]*[% ;\\\\])", "i")
  )
}
