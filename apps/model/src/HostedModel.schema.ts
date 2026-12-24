/**
 * Decodes the model and audience segments of a request path. The site forwards member requests to the matching
 * model’s member API. Server requests use the private service binding. Unknown model names reach neither API.
 *
 * **Details**
 *
 * decision: 2026-11-29-address-each-hosted-model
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
 * A model the model's Worker hosts, by the name its addresses carry
 *
 * **Details**
 *
 * The usage, catalog, access and knowledge models.
 *
 * @see {@link HostedModel.Encoded} for the names in the URL.
 * @category models
 */
// literal-case: the model's first URL path segment
export const HostedModel = LiteralKit(["usage", "catalog", "access", "knowledge"]).pipe(
  $I.annotate("HostedModel", {
    description: "A model the model's Worker hosts, by the name its addresses carry",
    examples: ["usage", "catalog", "access", "knowledge"]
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

export type HostedModel = typeof HostedModel.Type

export declare namespace HostedModel {
  /**
   * The model name in the first URL segment.
   *
   * @see {@link HostedModel} for the schema and canonical paths.
   * @category models
   */
  // literal-case: the model's first URL path segment
  export type Encoded = "usage" | "catalog" | "access" | "knowledge"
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
 * The member or server segment of a hosted model's address
 *
 * **Details**
 *
 * Which of a model's two APIs a path's second segment names.
 *
 * @see {@link ApiSegment.Encoded} for the input alternatives `"member"` and `"server"`
 * @category models
 */
// literal-case: the model's second URL path segment
export const ApiSegment = LiteralKit(["member", "server"]).pipe(
  $I.annotate("ApiSegment", {
    description: "The member or server segment of a hosted model's address"
  }),
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

export type ApiSegment = typeof ApiSegment.Type

export declare namespace ApiSegment {
  /**
   * The audience in the second URL segment, either member or server.
   *
   * @see {@link ApiSegment} for the schema that distinguishes the cases `"member"` and `"server"`
   * @category models
   */
  // literal-case: the model's second URL path segment
  export type Encoded = "member" | "server"
}

/**
 * A hosted model and one of its Apis
 *
 * **Details**
 *
 * The hosted model a path names, and which of its two Apis.
 *
 * @see {@link ModelAddressParts.Encoded} for the `model` and `api` fields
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
   * @see {@link ModelAddressParts} for the schema that checks the `model` and `api` fields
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
 * The decoded {@link ModelAddressParts} identify the model and Api. `/usage/member` and `/usage/member/m-1` are
 * usage's member Api, `/usage/server` its server's. A path whose first segment is no hosted model, or whose second
 * is neither Api, is refused. Encoding writes the Api's own path, without a member's id.
 *
 * **Example** (Reading the model and API from a member address)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { ModelAddress } from "@inventory/model-app/HostedModel"
 *
 * const address = ModelAddress.decodeOption("/usage/member/m-1")
 * O.map(address, ({ model, api }) => [model, api]) // => O.some(["usage", "member"])
 * ```
 *
 * @see {@link ModelAddress.Encoded} for the model address supplied as a string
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

export type ModelAddress = typeof ModelAddress.Type

export declare namespace ModelAddress {
  /**
   * The request path before it is decoded into model and API segments.
   *
   * @see {@link ModelAddress} for the schema that checks the model address supplied as a string
   * @category models
   */
  export type Encoded = string
}
