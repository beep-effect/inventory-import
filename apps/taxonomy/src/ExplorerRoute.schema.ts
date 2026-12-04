/**
 * The public links name a term and the view to open. The browser keeps the routes in the fragment so
 * each link can be served by the same static entry page.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Route from "effect/ui/Route"

/**
 * The browse root, term details, entity graph and a path that the browser could not read.
 *
 * @category models
 */
export const ExplorerRoute = Route.union({
  Home: Route.make("/"),
  Details: Route.make("/term/:id", { params: { id: S.NonEmptyString } }),
  Graph: Route.make("/term/:id/graph", { params: { id: S.NonEmptyString } }),
  NotFound: Route.make("/*")
})

/** The page represented by a browser history entry. */
export type ExplorerRoute = typeof ExplorerRoute.Type
