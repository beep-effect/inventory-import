/**
 * The body a knowledge route answers a refusal with.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { KnowledgeRefusalReason } from "@inventory/knowledge-contract/Knowledge.rejection"

import { $I } from "../../../internal/identity.ts"
import { RouteRefusalName } from "./RouteRefusalName.value.ts"

/**
 * A knowledge route's refusal: its name, and which check refused when the route's own checks did.
 *
 * @see {@link RouteRefusal.Encoded} for the refusal body a knowledge route sends.
 * @category models
 */
export class RouteRefusal extends S.Opaque<RouteRefusal, { readonly brand: unique symbol }>()(
  S.Struct({
    refused: RouteRefusalName.annotateKey({ description: "The refusal's name." }),
    reason: KnowledgeRefusalReason.annotateKey({ description: "Which check of the route refused." }).pipe(
      S.OptionFromOptionalKey
    )
  }).pipe(
    $I.annotate("RouteRefusal", {
      description: "A knowledge route's refusal: its name, and which check refused when the route's own checks did."
    })
  )
) {}

export declare namespace RouteRefusal {
  /**
   * A refusal as the route's JSON body gives it.
   *
   * @see {@link RouteRefusal} for the schema that reads the refusal's name and reason.
   * @category models
   */
  export interface Encoded {
    readonly refused: RouteRefusalName.Encoded
    readonly reason?: KnowledgeRefusalReason.Encoded
  }
}
