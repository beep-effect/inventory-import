/**
 * What `map shapes` reads from a scrubbed capture, what it prints and what it writes. Each body of the target's API
 * host becomes a JSON Schema, an Effect Schema module and a row of the report; the HTTP routes become one OpenAPI
 * document.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as CliError from "effect/cli/CliError"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

const text = S.NonEmptyString
const count = S.Int.check(S.isGreaterThanOrEqualTo(0))

/**
 * A body as an HTTP archive records it
 *
 * @see {@link HarBody.Encoded} for fields such as `mimeType` and `text`
 * @category models
 */
export class HarBody extends S.Opaque<HarBody, { readonly brand: unique symbol }>()(
  S.Struct({
    mimeType: S.String.pipe(S.annotateKey({ description: "Media type the archive recorded for the body" })),
    text: S.String.pipe(S.annotateKey({ description: "Body text, when the archive kept it" }), S.OptionFromOptionalKey),
    encoding: S.String.pipe(
      S.annotateKey({ description: "Encoding of the body text, such as base64" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("HarBody", { description: "A body as an HTTP archive records it" }))
) {}

/**
 * One request and its response as an HTTP archive records them
 *
 * **Details**
 *
 * Only the parts `map shapes` reads: the method, the address, a sent body and the response's status and body.
 *
 * @see {@link HarExchange.Encoded} for the `request` and `response` fields
 * @category models
 */
export class HarExchange extends S.Opaque<HarExchange, { readonly brand: unique symbol }>()(
  S.Struct({
    request: S.Struct({
      method: text.pipe(S.annotateKey({ description: "HTTP request method" })),
      url: text.pipe(S.annotateKey({ description: "Address the request was sent to" })),
      postData: HarBody.pipe(
        S.annotateKey({ description: "Body the request sent, when it sent one" }),
        S.OptionFromOptionalKey
      )
    }).pipe(S.annotateKey({ description: "The request as sent" })),
    response: S.Struct({
      status: S.Int.pipe(S.annotateKey({ description: "HTTP status code of the response" })),
      content: HarBody.pipe(S.annotateKey({ description: "Body of the response" }))
    }).pipe(S.annotateKey({ description: "The response as received" }))
  }).pipe($I.annotate("HarExchange", { description: "One request and its response as an HTTP archive records them" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(HarExchange)
}

/**
 * The JSON Schema construct the printer has no Effect Schema for
 *
 * **Details**
 *
 * The printer covers only what quicktype writes for captured bodies, and names anything else with its place.
 *
 * @see {@link ShapeRefused.Encoded} for fields such as `_tag` and `construct`
 * @category errors
 */
export class ShapeRefused extends S.TaggedError<ShapeRefused, { readonly brand: unique symbol }>($I.id("ShapeRefused"))(
  "ShapeRefused",
  {
    construct: text.pipe(S.annotateKey({ description: "The construct outside the printed subset" })),
    at: S.String.pipe(S.annotateKey({ description: "JSON Pointer of the construct in the JSON Schema" }))
  },
  { description: "The JSON Schema construct the printer has no Effect Schema for" }
) {
  /** Name the construct and where it is. */
  override get message(): string {
    return `The Effect Schema printer does not cover ${this.construct} at #${this.at}`
  }

  /** The diagnostic rendered by the CLI on standard error. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}

/**
 * quicktype or har-to-openapi could not infer a shape from the captured bodies
 *
 * @see {@link ShapeInferenceFailed.Encoded} for fields such as `_tag` and `tool`
 * @category errors
 */
export class ShapeInferenceFailed extends S.TaggedError<ShapeInferenceFailed, { readonly brand: unique symbol }>(
  $I.id("ShapeInferenceFailed")
)(
  "ShapeInferenceFailed",
  {
    // literal-case: the tools' own package names
    tool: S.Literals(["quicktype", "har-to-openapi"]).pipe(S.annotateKey({ description: "The inferring tool" })),
    reason: text.pipe(S.annotateKey({ description: "What the tool said, without body data" }))
  },
  { description: "quicktype or har-to-openapi could not infer a shape from the captured bodies" }
) {
  /** Name the tool and its reason. */
  override get message(): string {
    return `${this.tool} could not infer a shape: ${this.reason}`
  }

  /** The diagnostic rendered by the CLI on standard error. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}

/**
 * One declaration of a printed Effect Schema module
 *
 * @see {@link PrintedDeclaration.Encoded} for the `name` and `expression` fields
 * @category models
 */
export class PrintedDeclaration extends S.Opaque<PrintedDeclaration, { readonly brand: unique symbol }>()(
  S.Struct({
    name: text.pipe(S.annotateKey({ description: "Name the module exports the schema under" })),
    expression: text.pipe(S.annotateKey({ description: "Effect Schema expression, with S as effect/Schema" }))
  }).pipe($I.annotate("PrintedDeclaration", { description: "One declaration of a printed Effect Schema module" }))
) {}

/**
 * An Effect v4 Schema module printed from one JSON Schema
 *
 * **Details**
 *
 * The {@link PrintedDeclaration} entries come in dependency order, the root last, and the text is the whole module.
 *
 * @see {@link PrintedModule.Encoded} for fields such as `root` and `declarations`
 * @category models
 */
export class PrintedModule extends S.Opaque<PrintedModule, { readonly brand: unique symbol }>()(
  S.Struct({
    root: text.pipe(S.annotateKey({ description: "Name of the schema for the whole body" })),
    declarations: S.NonEmptyArray(PrintedDeclaration).pipe(
      S.annotateKey({ description: "Declarations in dependency order" })
    ),
    text: text.pipe(S.annotateKey({ description: "Module source text" }))
  }).pipe($I.annotate("PrintedModule", { description: "An Effect v4 Schema module printed from one JSON Schema" }))
) {}

/**
 * The files written for the bodies of one part of one route
 *
 * @see {@link ShapeFiles.Encoded} for fields such as `name` and `operation`
 * @category models
 */
export class ShapeFiles extends S.Opaque<ShapeFiles, { readonly brand: unique symbol }>()(
  S.Struct({
    name: text.pipe(S.annotateKey({ description: "Name of the root schema" })),
    operation: text.pipe(
      S.annotateKey({ description: "Method and route, with a GraphQL operation name when one was sent" })
    ),
    part: S.Literals(["Request", "Response"]).pipe(S.annotateKey({ description: "Which body of the exchange" })),
    samples: S.Int.check(S.isGreaterThan(0)).pipe(S.annotateKey({ description: "Bodies the shape was inferred from" })),
    jsonSchema: text.pipe(S.annotateKey({ description: "Path of the JSON Schema file" })),
    effectSchema: text.pipe(S.annotateKey({ description: "Path of the Effect Schema module" }))
  }).pipe($I.annotate("ShapeFiles", { description: "The files written for the bodies of one part of one route" }))
) {}

/**
 * What map shapes wrote for one capture
 *
 * @see {@link ShapesReport.Encoded} for fields such as `target` and `folder`
 * @category models
 */
export class ShapesReport extends S.Opaque<ShapesReport, { readonly brand: unique symbol }>()(
  S.Struct({
    target: text.pipe(S.annotateKey({ description: "Target identifier" })),
    folder: text.pipe(S.annotateKey({ description: "Folder the files were written to" })),
    exchanges: count.pipe(S.annotateKey({ description: "Exchanges in the capture" })),
    apiExchanges: count.pipe(S.annotateKey({ description: "Exchanges with the target's API host" })),
    shapes: S.Array(ShapeFiles).pipe(S.annotateKey({ description: "Shapes written, by operation and part" })),
    openApi: text.pipe(
      S.annotateKey({ description: "Path of the OpenAPI document, when the capture held an HTTP route" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("ShapesReport", { description: "What map shapes wrote for one capture" }))
) {
  static readonly FromJson = S.fromJsonString(ShapesReport).pipe(
    withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) }))
  )
}

export declare namespace HarBody {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link HarBody} for the schema that checks input fields such as `mimeType` and `text`
   * @category models
   */
  export interface Encoded {
    readonly mimeType: string
    readonly text?: string
    readonly encoding?: string
  }
}
export declare namespace HarExchange {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link HarExchange} for the schema that checks the request and response
   * @category models
   */
  export interface Encoded {
    readonly request: {
      readonly method: string
      readonly url: string
      readonly postData?: HarBody.Encoded
    }
    readonly response: {
      readonly status: number
      readonly content: HarBody.Encoded
    }
  }
}
export declare namespace ShapeRefused {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link ShapeRefused} for the schema that checks the `ShapeRefused` record
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ShapeRefused"
    readonly construct: string
    readonly at: string
  }
}
export declare namespace ShapeInferenceFailed {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link ShapeInferenceFailed} for the schema that checks the `ShapeInferenceFailed` record
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ShapeInferenceFailed"
    readonly tool: "quicktype" | "har-to-openapi"
    readonly reason: string
  }
}
export declare namespace PrintedDeclaration {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link PrintedDeclaration} for the schema that checks input fields such as `name` and `expression`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly expression: string
  }
}
export declare namespace PrintedModule {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link PrintedModule} for the schema that checks input fields such as `root` and `declarations`
   * @category models
   */
  export interface Encoded {
    readonly root: string
    readonly declarations: readonly [PrintedDeclaration.Encoded, ...ReadonlyArray<PrintedDeclaration.Encoded>]
    readonly text: string
  }
}
export declare namespace ShapeFiles {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link ShapeFiles} for the schema that checks input fields such as `name` and `operation`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly operation: string
    readonly part: "Request" | "Response"
    readonly samples: number
    readonly jsonSchema: string
    readonly effectSchema: string
  }
}
export declare namespace ShapesReport {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link ShapesReport} for the schema that checks fields such as `target` and `folder`
   * @category models
   */
  export interface Encoded {
    readonly target: string
    readonly folder: string
    readonly exchanges: number
    readonly apiExchanges: number
    readonly shapes: ReadonlyArray<ShapeFiles.Encoded>
    readonly openApi?: string
  }
}
