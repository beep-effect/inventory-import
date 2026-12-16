/**
 * The public links name a term and the view to open. The browser keeps the routes in the fragment so
 * each link can be served by the same static entry page.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Route from "effect/ui/Route"

/**
 * The page represented by a browser history entry. It can open the browse root, term details, the entity graph, or the fallback for an unreadable path.
 *
 * @category models
 */
export const ExplorerRoute = Route.union({
  Home: Route.make("/"),
  Details: Route.make("/term/:id", { params: { id: S.NonEmptyString } }),
  Graph: Route.make("/term/:id/graph", { params: { id: S.NonEmptyString } }),
  NotFound: Route.make("/*")
})

export type ExplorerRoute = typeof ExplorerRoute.Type
