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
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "./internal/identity.ts"

/**
 * The models the Worker hosts, by the name their addresses carry: the usage model and the catalog's (host-14).
 *
 * @category schemas
 */
// literal-case: the model's first URL path segment
export const HostedModel = LiteralKit(["usage", "catalog"]).pipe(
  $I.annotate("HostedModel", {
    description: "A model the model's Worker hosts, by the name its addresses carry",
    examples: ["usage", "catalog"]
  }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema),
    /**
     * The canonical member route on the model Worker, such as `/usage/member`. The public URL carries the addressed
     * member in its `member` query parameter. The site also accepts the legacy member suffix, then forwards this
     * canonical path with the member assertion in an internal header. The model checks it against the live session.
     */
    memberPath: (model: HostedModel.Encoded): string => `/${model}/${ApiSegment.Enum.member}`,
    /** The service binding path for a server-only request, such as `/usage/server` for `TakeCall`. */
    serverPath: (model: HostedModel.Encoded): string => `/${model}/${ApiSegment.Enum.server}`
  }))
)

/**
 * One model the Worker hosts.
 *
 * @category models
 */
export type HostedModel = typeof HostedModel.Type

/**
 * `HostedModel` on the wire.
 *
 * @category models
 */
export declare namespace HostedModel {
  // literal-case: the model's first URL path segment
  export type Encoded = "usage" | "catalog"
}

/**
 * The model gateway's internal assertion of the member in a live read's address.
 *
 * @category constants
 */
export const addressedMemberHeader = "x-model-addressed-member"

/**
 * The query parameter containing the model transport's serialized live read.
 *
 * @category constants
 */
export const modelLiveReadParam = "read"

/**
 * Which of a model's two APIs a path's second segment names.
 *
 * @category schemas
 */
// literal-case: the model's second URL path segment
export const ApiSegment = LiteralKit(["member", "server"]).pipe(
  $I.annotate("ApiSegment", {
    description: "The member or server segment of a hosted model's address"
  }),
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

/**
 * One segment selecting a hosted model's API.
 *
 * @category models
 */
export type ApiSegment = typeof ApiSegment.Type

/**
 * An API segment on the wire.
 *
 * @category models
 */
export declare namespace ApiSegment {
  // literal-case: the model's second URL path segment
  export type Encoded = "member" | "server"
}

/** The hosted model a path names, and which of its two Apis. */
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

/** `ModelAddressParts` on the wire. */
export declare namespace ModelAddressParts {
  export interface Encoded {
    readonly model: HostedModel.Encoded
    readonly api: ApiSegment.Encoded
  }
}

/**
 * A request's path read as the model and Api it names: `/usage/member` and `/usage/member/m-1` are usage's member Api,
 * `/usage/server` its server's. A path whose first segment is no hosted model, or whose second is neither Api, is
 * refused. Encoding writes the Api's own path, without a member's id.
 *
 * @example ModelAddress.decodeOption("/usage/member/m-1") // Some({ model: "usage", api: "member" })
 */
export const ModelAddress = S.String.pipe(
  S.decodeTo(
    ModelAddressParts,
    SchemaTransformation.transformEffect({
      decode: (path: string) => {
        const segments = Str.split("/")(path)
        return Effect.fromOption(
          O.all({
            model: O.flatMap(A.get(segments, 1), HostedModel.decodeUnknownOption),
            api: O.flatMap(A.get(segments, 2), ApiSegment.decodeUnknownOption)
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
  }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

/** The decoded value of `ModelAddress`. */
export type ModelAddress = typeof ModelAddress.Type

/** `ModelAddress` on the wire. */
export declare namespace ModelAddress {
  export type Encoded = string
}
