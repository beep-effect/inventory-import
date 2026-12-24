/**
 * What `map routes` prints: every route the app is known to have, with where it was seen and whether the walk reached
 * it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { RouteTemplate, StateId } from "./StateGraph.schema.ts"
import { $I } from "./internal/identity.ts"

const text = S.NonEmptyString

/**
 * Where a route was seen: a state of the walk on it, a link in a state's snapshot, or a path in a saved bundle
 *
 * @see {@link RouteEvidence.Encoded} for the input alternatives including `Visit.Encoded` and `Link.Encoded`
 * @category models
 */
export const RouteEvidence = S.TaggedUnion({
  Visit: {
    state: StateId.pipe(S.annotateKey({ description: "A state of the walk on this route" }))
  },
  Link: {
    state: StateId.pipe(S.annotateKey({ description: "A state whose snapshot links to this route" }))
  },
  Bundle: {
    file: text.pipe(S.annotateKey({ description: "The saved bundle" })),
    matched: text.pipe(S.annotateKey({ description: "The path literal as the bundle writes it" }))
  }
}).pipe(
  $I.annotate("RouteEvidence", {
    description:
      "Where a route was seen: a state of the walk on it, a link in a state's snapshot, or a path in a saved bundle"
  })
)
export type RouteEvidence = typeof RouteEvidence.Type
export declare namespace RouteEvidence {
  /**
   * The `Visit` case of the union, narrowed by its tag.
   *
   * @category models
   */
  export type Visit = Extract<RouteEvidence, { readonly _tag: "Visit" }>
  /**
   * The encoded side of the `Visit` case.
   *
   * @category models
   */
  export namespace Visit {
    /**
     * Fields carried by the encoded representation.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Visit"
      readonly state: string
    }
  }
  /**
   * The `Link` case of the union, narrowed by its tag.
   *
   * @category models
   */
  export type Link = Extract<RouteEvidence, { readonly _tag: "Link" }>
  /**
   * The encoded side of the `Link` case.
   *
   * @category models
   */
  export namespace Link {
    /**
     * Fields carried by the encoded representation.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Link"
      readonly state: string
    }
  }
  /**
   * The `Bundle` case of the union, narrowed by its tag.
   *
   * @category models
   */
  export type Bundle = Extract<RouteEvidence, { readonly _tag: "Bundle" }>
  /**
   * The encoded side of the `Bundle` case.
   *
   * @category models
   */
  export namespace Bundle {
    /**
     * Fields carried by the encoded representation.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Bundle"
      readonly file: string
      readonly matched: string
    }
  }
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link RouteEvidence} for the schema that checks the `Visit.Encoded | Link.Encoded | Bundle.Encoded` input
   * @category models
   */
  export type Encoded = Visit.Encoded | Link.Encoded | Bundle.Encoded
}

/**
 * Reached: a state of the walk is on the route. Unreached: known and not walked. Denied: the target refuses it or never records it
 *
 * @see {@link RouteStatus.Encoded} for the accepted route status values
 * @category models
 */
export const RouteStatus = LiteralKit(["Reached", "Unreached", "Denied"]).pipe(
  $I.annotate("RouteStatus", {
    description:
      "Reached: a state of the walk is on the route. Unreached: known and not walked. Denied: the target refuses it or never records it"
  })
)
export type RouteStatus = typeof RouteStatus.Type
export declare namespace RouteStatus {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link RouteStatus} for the schema that checks the accepted route status values
   * @category models
   */
  export type Encoded = RouteStatus
}

/**
 * One route the app is known to have, with its status and where it was seen
 *
 * @see {@link KnownRoute.Encoded} for fields such as `route` and `status`
 * @category models
 */
export class KnownRoute extends S.Opaque<KnownRoute, { readonly brand: unique symbol }>()(
  S.Struct({
    route: RouteTemplate.pipe(S.annotateKey({ description: "The route template" })),
    status: RouteStatus.pipe(S.annotateKey({ description: "Whether the walk reached it" })),
    evidence: S.NonEmptyArray(RouteEvidence.pipe(S.annotateKey({ description: "One place it was seen" }))).pipe(
      S.annotateKey({ description: "Where it was seen" })
    )
  }).pipe(
    $I.annotate("KnownRoute", {
      description: "One route the app is known to have, with its status and where it was seen"
    })
  )
) {}
export declare namespace KnownRoute {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link KnownRoute} for the schema that checks input fields such as `route` and `status`
   * @category models
   */
  export interface Encoded {
    readonly route: string
    readonly status: RouteStatus.Encoded
    readonly evidence: readonly [RouteEvidence.Encoded, ...ReadonlyArray<RouteEvidence.Encoded>]
  }
}

/**
 * The routes of a walked app: those the walk reached, those it saw and did not reach, and those the target denies
 *
 * @see {@link RoutesReport.Encoded} for fields such as `target` and `graph`
 * @category models
 */
export class RoutesReport extends S.Opaque<RoutesReport, { readonly brand: unique symbol }>()(
  S.Struct({
    target: text.pipe(S.annotateKey({ description: "The target file's id" })),
    graph: text.pipe(S.annotateKey({ description: "The state graph read" })),
    routes: S.Array(KnownRoute.pipe(S.annotateKey({ description: "One route" }))).pipe(
      S.annotateKey({ description: "Every known route, sorted by template" })
    )
  }).pipe(
    $I.annotate("RoutesReport", {
      description:
        "The routes of a walked app: those the walk reached, those it saw and did not reach, and those the target denies"
    })
  )
) {}
export declare namespace RoutesReport {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link RoutesReport} for the schema that checks fields such as `target` and `graph`
   * @category models
   */
  export interface Encoded {
    readonly target: string
    readonly graph: string
    readonly routes: ReadonlyArray<KnownRoute.Encoded>
  }
}
