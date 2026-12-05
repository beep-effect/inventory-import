/**
 * Which models the model's Worker hosts, and each one's two addresses on it: `/<model>/member` for what a member's page
 * may send, `/<model>/server` for what only the site's Worker sends ("A model's address: `/api/model/<model>/member`",
 * `explorations/alchemy-domain/DECISIONS.md`, "Move 3, second round"). The site's Worker forwards a page's call from
 * `/api/model/<model>/member` to the first, and the web's client sends there. The one thing not to break: the list is
 * closed, so a name that is not hosted reaches no Api, and a model joins by being added here and to the Worker's table
 * of Apis (`Models.host.ts`), which the type-check holds to this list.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * A model the model's Worker hosts, by the name its addresses carry
 *
 * **Details**
 *
 * The models the Worker hosts, by the name their addresses carry: the usage model and the catalog's (host-14).
 *
 * @category models
 */
// literal-case: the model's first URL path segment
export const HostedModel = LiteralKit(["usage", "catalog"]).pipe(
  $I.annotate("HostedModel", {
    description: "A model the model's Worker hosts, by the name its addresses carry",
    examples: ["usage", "catalog"]
  })
)

export type HostedModel = typeof HostedModel.Type

export declare namespace HostedModel {
  /**
   * The model name in the first URL segment, either usage or catalog.
   *
   * @category models
   */
  // literal-case: the model's first URL path segment
  export type Encoded = "usage" | "catalog"
}

/**
 * The member or server segment of a hosted model's address
 *
 * **Details**
 *
 * Which of a model's two APIs a path's second segment names.
 *
 * @category models
 */
// literal-case: the model's second URL path segment
export const ApiSegment = LiteralKit(["member", "server"]).pipe(
  $I.annotate("ApiSegment", {
    description: "The member or server segment of a hosted model's address"
  })
)

export type ApiSegment = typeof ApiSegment.Type

export declare namespace ApiSegment {
  /**
   * The audience in the second URL segment, either member or server.
   *
   * @category models
   */
  // literal-case: the model's second URL path segment
  export type Encoded = "member" | "server"
}

/**
 * Where a member's page reaches `model` on the Worker: `/usage/member`. A live read's address adds the member's id as
 * its last segment (decided by the rule on 2026-11-27, for Benjamin to overrule), so a path under it is the member's
 * too.
 *
 * @category formatting
 */
export const memberPathOf = (model: HostedModel): string => `/${model}/${ApiSegment.Enum.member}`

/**
 * Where the site's Worker reaches what only a server may send to `model` (`TakeCall` for usage), over the service
 * binding: `/usage/server`.
 *
 * @category formatting
 */
export const serverPathOf = (model: HostedModel): string => `/${model}/${ApiSegment.Enum.server}`

/**
 * A hosted model and one of its Apis
 *
 * **Details**
 *
 * The hosted model a path names, and which of its two Apis.
 *
 * @category models
 */
export class ModelAddressParts extends S.Opaque<ModelAddressParts, { readonly brand: unique symbol }>()(
  S.Struct({
    model: HostedModel.pipe(S.annotateKey({ description: "The model the path's first segment names" })),
    api: ApiSegment.pipe(S.annotateKey({ description: "The Api the path's second segment names" }))
  }).pipe(
    $I.annotate("ModelAddressParts", {
      description: "A hosted model and one of its Apis"
    })
  )
) {}

export declare namespace ModelAddressParts {
  /**
   * The model name and API segment as they appear on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly model: HostedModel.Encoded
    readonly api: ApiSegment.Encoded
  }
}

/**
 * A request path read as the hosted model and Api it names
 *
 * **Details**
 *
 * A request's path read as the model and Api it names: `/usage/member` and `/usage/member/m-1` are usage's member Api,
 * `/usage/server` its server's. A path whose first segment is no hosted model, or whose second is neither Api, is
 * refused. Encoding writes the Api's own path, without a member's id.
 *
 * **Example** (Reading the model and API from a member address)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { ModelAddress } from "@inventory/model-app/HostedModel"
 *
 * const address = S.decodeOption(ModelAddress)("/usage/member/m-1")
 * O.map(address, ({ model, api }) => [model, api]) // => O.some(["usage", "member"])
 * ```
 *
 * @category models
 */
export const ModelAddress = S.String.pipe(
  S.decodeTo(
    ModelAddressParts,
    SchemaTransformation.transformEffect({
      decode: (path: string) => {
        const segments = Str.split("/")(path)
        return Effect.fromOption(
          O.all({
            model: O.flatMap(A.get(segments, 1), S.decodeUnknownOption(HostedModel)),
            api: O.flatMap(A.get(segments, 2), S.decodeUnknownOption(ApiSegment))
          })
        ).pipe(
          Effect.mapError(
            () => new SchemaIssue.InvalidValue({ message: "a path that names no hosted model's Api" }, path)
          )
        )
      },
      encode: ({ model, api }: ModelAddressParts.Encoded) => Effect.succeed(`/${model}/${api}`)
    })
  ),
  $I.annotate("ModelAddress", {
    description: "A request path read as the hosted model and Api it names"
  })
)

export type ModelAddress = typeof ModelAddress.Type

export declare namespace ModelAddress {
  /**
   * The request path before it is decoded into model and API segments.
   *
   * @category models
   */
  export type Encoded = string
}
