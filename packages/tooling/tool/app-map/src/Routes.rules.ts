/**
 * The rules of `map routes`: the paths a saved bundle names, and each known route's status against the walk.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { KnownRoute, RouteEvidence, RouteStatus } from "./Routes.schema.ts"
import { isIdSegment, routeTemplate } from "./StateGraph.rules.ts"
import type { RouteTemplate, StateGraph } from "./StateGraph.schema.ts"
import type { Target } from "./Target.schema.ts"

/** A quoted literal that is a path: a slash, then segments of letters, digits and `-._~:$`. */
/**
 * A quoted path where a router keeps one: the key of an object (`"/people": () => …`, a table of pages) or the value
 * of `path`, `to`, `href`, `pathname` or `from`. A path compared or fetched elsewhere in a bundle is an endpoint more
 * often than a page, so it is not read.
 */
const routedPath =
  /(?:\b(?:path|to|href|pathname|from)\s*:\s*(["'`])(\/[A-Za-z][A-Za-z0-9\-._~:$/]*)\1)|(?:(["'`])(\/[A-Za-z][A-Za-z0-9\-._~:$/]*)\3\s*:)/g
const fileEnding = /\.[A-Za-z0-9]{1,5}$/
const maxSegments = 6

const under: {
  (prefix: string): (path: string) => boolean
  (path: string, prefix: string): boolean
} = dual(
  2,
  (path: string, prefix: string): boolean =>
    path === prefix || Str.startsWith(path, Str.endsWith(prefix, "/") ? prefix : `${prefix}/`)
)

interface BundlePath {
  readonly route: RouteTemplate
  readonly matched: string
}

const withoutTrailingSlash = (literal: string): string =>
  literal.length > 1 && Str.endsWith(literal, "/") ? Str.slice(literal, 0, -1) : literal

const isPagePath = (input: {
  readonly trimmed: string
  readonly segments: ReadonlyArray<string>
  readonly apiPaths: ReadonlyArray<string>
}): boolean =>
  input.segments.length <= maxSegments &&
  A.every(input.segments, Str.isNonEmpty) &&
  !fileEnding.test(input.trimmed) &&
  !A.some(input.apiPaths, (prefix) => under(input.trimmed, prefix))

const templateOf = (segments: ReadonlyArray<string>): RouteTemplate =>
  `/${A.join(
    A.map(segments, (segment) => (Str.startsWith(segment, "$") ? `:${Str.slice(segment, 1)}` : segment)),
    "/"
  )}`

const bundlePath = (input: {
  readonly literal: string
  readonly apiPaths: ReadonlyArray<string>
}): O.Option<BundlePath> => {
  const trimmed = withoutTrailingSlash(input.literal)
  const segments = Str.split(Str.slice(trimmed, 1), "/")
  return isPagePath({ trimmed, segments, apiPaths: input.apiPaths })
    ? O.some({ route: templateOf(segments), matched: input.literal })
    : O.none()
}

/**
 * The page paths one saved bundle names, as route templates, with the literal each came from
 *
 * **Details**
 *
 * A quoted string is read as a page path when a router would keep it there (an object's key, or the value of
 * `path`, `to`, `href`, `pathname` or `from`), it starts with a slash and a letter, has at most six segments, no empty
 * segment and no file ending, and is not under one of the target's API paths. A `$name` segment (the form file-based
 * routers write) reads as `:name`. A client library's table of endpoints passes the same test, so a path found only in
 * a bundle is a guess: `map routes` lists it as unreached, for the walk or a person to rule out.
 *
 * @category programs
 */
export const bundlePaths = (input: { readonly text: string; readonly target: Target }): ReadonlyArray<BundlePath> => {
  const apiPaths = O.getOrElse(O.fromNullishOr(input.target.apiPaths), (): ReadonlyArray<string> => [])
  const found = A.getSomes(
    A.map(A.fromIterable(Str.matchAll(input.text, routedPath)), ([, , asValue, , asKey]) =>
      O.flatMap(O.fromNullishOr(asValue ?? asKey), (literal) => bundlePath({ literal, apiPaths }))
    )
  )
  return A.dedupeWith(found, (left, right) => left.route === right.route)
}

// A bundle's path joins a walked template only where its own segment, at each of the template's parameters, is a
// parameter or an id: /imports/123 is the walked /imports/:id, while /imports/new is a page of its own.
const walkedRoute = (input: {
  readonly route: RouteTemplate
  readonly walked: ReadonlyArray<RouteTemplate>
}): RouteTemplate => {
  const template = routeTemplate({ path: input.route, templates: input.walked })
  const ownWord = A.some(
    A.zip(Str.split(template, "/"), Str.split(input.route, "/")),
    ([part, segment]) => Str.startsWith(part, ":") && !Str.startsWith(segment, ":") && !isIdSegment(segment)
  )
  return ownWord ? input.route : template
}

/**
 * Whether the target refuses a route or never records it: a template, or a page's own path
 *
 * @category programs
 */
export const isDenied = (input: { readonly route: RouteTemplate | string; readonly target: Target }): boolean =>
  A.some([...input.target.denyPaths, ...input.target.capture.denyRoutes], (prefix) => under(input.route, prefix))

/**
 * Every route the walk and the bundles know, each with its status and evidence, sorted by template
 *
 * **Details**
 *
 * A state's route is Reached. A route that a state links to or a bundle names, and that no state is on, is
 * Unreached, or Denied when the target's deny paths or deny routes cover it. Bundle paths are matched to the
 * templates the walk already knows first, so a page the walk reached by an id is not listed again by its literal; a
 * word where the template has a parameter (`/imports/new` beside `/imports/:id`) stays a route of its own.
 *
 * @category programs
 */
export const knownRoutes = (input: {
  readonly graph: StateGraph
  readonly bundles: ReadonlyArray<{ readonly file: string; readonly text: string }>
  readonly target: Target
}): ReadonlyArray<KnownRoute> => {
  const walked = A.dedupe(A.map(input.graph.states, (state) => state.route))
  const visits = A.map(input.graph.states, (state) => ({
    route: state.route,
    evidence: RouteEvidence.cases.Visit.make({ state: state.id })
  }))
  const links = A.flatMap(input.graph.states, (state) =>
    A.map(state.links, (route) => ({ route, evidence: RouteEvidence.cases.Link.make({ state: state.id }) }))
  )
  const named = A.flatMap(input.bundles, (bundle) =>
    A.map(bundlePaths({ text: bundle.text, target: input.target }), (found) => ({
      route: walkedRoute({ route: found.route, walked }),
      evidence: RouteEvidence.cases.Bundle.make({ file: bundle.file, matched: found.matched })
    }))
  )
  const grouped = A.reduce(
    [...visits, ...links, ...named],
    HashMap.empty<RouteTemplate, A.NonEmptyReadonlyArray<RouteEvidence>>(),
    (map, entry) => {
      const next: A.NonEmptyReadonlyArray<RouteEvidence> = pipe(
        HashMap.get(map, entry.route),
        O.match({
          onNone: () => A.of(entry.evidence),
          onSome: (held) => A.append(held, entry.evidence)
        })
      )
      return pipe(map, HashMap.set<RouteTemplate, A.NonEmptyReadonlyArray<RouteEvidence>>(entry.route, next))
    }
  )
  const reached = (route: RouteTemplate): boolean => A.contains(walked, route)
  const sameEvidence = S.toEquivalence(RouteEvidence)
  return pipe(
    A.fromIterable(grouped),
    A.map(([route, evidence]) =>
      KnownRoute.make({
        route,
        status: reached(route)
          ? RouteStatus.Enum.Reached
          : isDenied({ route, target: input.target })
            ? RouteStatus.Enum.Denied
            : RouteStatus.Enum.Unreached,
        evidence: A.dedupeWith(evidence, sameEvidence)
      })
    ),
    A.sort(Order.mapInput(Order.String, (known: KnownRoute) => known.route))
  )
}
