/**
 * The map store: the target's map folder, its parts, the tables `map validate` rebuilds from them for DuckDB, and what
 * `map validate` finds wrong with it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as CliError from "effect/cli/CliError"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

const text = S.NonEmptyString
const hash = S.String.check(S.isPattern(/^[a-f0-9]{64}$/))
const count = S.Int.check(S.isGreaterThanOrEqualTo(0))

/**
 * A kind of raw capture file, which lives outside every repository and never in the store
 *
 * @see {@link RawKind.Encoded} for the accepted raw kind values
 * @category models
 */
export const RawKind = LiteralKit([
  "Har",
  "Trace",
  "Video",
  "Screenshot",
  "Clip",
  "SessionFile",
  "BrowserProfile"
]).pipe(
  $I.annotate("RawKind", {
    description: "A kind of raw capture file, which lives outside every repository and never in the store"
  })
)
export type RawKind = typeof RawKind.Type
export declare namespace RawKind {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link RawKind} for the schema that checks the accepted raw kind values
   * @category models
   */
  export type Encoded = RawKind
}

/**
 * Where a raw file was found: inside the store, or among the repository's tracked files
 *
 * @see {@link RawPlace.Encoded} for the accepted raw place values
 * @category models
 */
export const RawPlace = LiteralKit(["Store", "Repository"]).pipe(
  $I.annotate("RawPlace", {
    description: "Where a raw file was found: inside the store, or among the repository's tracked files"
  })
)
export type RawPlace = typeof RawPlace.Type
export declare namespace RawPlace {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link RawPlace} for the schema that checks the accepted raw place values
   * @category models
   */
  export type Encoded = RawPlace
}

/**
 * A part of the store, named by the command that writes it
 *
 * **Details**
 *
 * `map state` writes the StateGraph, `map components` the Components and Tokens, `map shapes` the Shapes report, each
 * JsonSchema and SchemaModule and the OpenApi document. `map validate` writes the Manifest and each Table.
 *
 * @see {@link StorePart.Encoded} for the accepted store part values
 * @category models
 */
export const StorePart = LiteralKit([
  "StateGraph",
  "Components",
  "Tokens",
  "Shapes",
  "JsonSchema",
  "SchemaModule",
  "OpenApi",
  "Manifest",
  "Table"
]).pipe($I.annotate("StorePart", { description: "A part of the store, named by the command that writes it" }))
export type StorePart = typeof StorePart.Type
export declare namespace StorePart {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link StorePart} for the schema that checks the accepted store part values
   * @category models
   */
  export type Encoded = StorePart
}

/**
 * What map validate found wrong: a part that does not decode, a file no command writes, a raw file in the store or the
 * repository, a secret's value, or a raw reference inside a repository
 *
 * @see {@link StoreFinding.Encoded} for the input alternatives including `Undecodable.Encoded` and `UnknownFile.Encoded`
 * @category models
 */
export const StoreFinding = S.TaggedUnion({
  Undecodable: {
    file: text.pipe(S.annotateKey({ description: "The file, relative to the store" })),
    part: StorePart.pipe(S.annotateKey({ description: "The part its name says it is" }))
  },
  UnknownFile: {
    file: text.pipe(S.annotateKey({ description: "The file, relative to the store, that no map command writes" }))
  },
  RawFile: {
    file: text.pipe(S.annotateKey({ description: "The file, relative to the store or to the repository's root" })),
    kind: RawKind.pipe(S.annotateKey({ description: "The kind of raw file its name says it is" })),
    place: RawPlace.pipe(S.annotateKey({ description: "Where it was found" }))
  },
  SecretValue: {
    file: text.pipe(S.annotateKey({ description: "The file, relative to the store" })),
    offset: count.pipe(S.annotateKey({ description: "Byte offset of the first match" })),
    sha256: hash.pipe(S.annotateKey({ description: "SHA-256 of the secret, never the secret" }))
  },
  RawReferenceInRepository: {
    file: text.pipe(S.annotateKey({ description: "The store file that names it" })),
    path: text.pipe(S.annotateKey({ description: "The raw file's path, inside a Git repository" }))
  }
}).pipe(
  $I.annotate("StoreFinding", {
    description:
      "What map validate found wrong: a part that does not decode, a file no command writes, a raw file in the store or the repository, a secret's value, or a raw reference inside a repository"
  })
)
export type StoreFinding = typeof StoreFinding.Type
export declare namespace StoreFinding {
  /**
   * The `Undecodable` case of the union, narrowed by its tag.
   *
   * @category models
   */
  export type Undecodable = Extract<StoreFinding, { readonly _tag: "Undecodable" }>
  /**
   * The encoded side of the `Undecodable` case.
   *
   * @category models
   */
  export namespace Undecodable {
    /**
     * Fields carried by the encoded representation.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Undecodable"
      readonly file: string
      readonly part: StorePart.Encoded
    }
  }
  /**
   * The `UnknownFile` case of the union, narrowed by its tag.
   *
   * @category models
   */
  export type UnknownFile = Extract<StoreFinding, { readonly _tag: "UnknownFile" }>
  /**
   * The encoded side of the `UnknownFile` case.
   *
   * @category models
   */
  export namespace UnknownFile {
    /**
     * Fields carried by the encoded representation.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "UnknownFile"
      readonly file: string
    }
  }
  /**
   * The `RawFile` case of the union, narrowed by its tag.
   *
   * @category models
   */
  export type RawFile = Extract<StoreFinding, { readonly _tag: "RawFile" }>
  /**
   * The encoded side of the `RawFile` case.
   *
   * @category models
   */
  export namespace RawFile {
    /**
     * Fields carried by the encoded representation.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "RawFile"
      readonly file: string
      readonly kind: RawKind.Encoded
      readonly place: RawPlace.Encoded
    }
  }
  /**
   * The `SecretValue` case of the union, narrowed by its tag.
   *
   * @category models
   */
  export type SecretValue = Extract<StoreFinding, { readonly _tag: "SecretValue" }>
  /**
   * The encoded side of the `SecretValue` case.
   *
   * @category models
   */
  export namespace SecretValue {
    /**
     * Fields carried by the encoded representation.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SecretValue"
      readonly file: string
      readonly offset: number
      readonly sha256: string
    }
  }
  /**
   * The `RawReferenceInRepository` case of the union, narrowed by its tag.
   *
   * @category models
   */
  export type RawReferenceInRepository = Extract<StoreFinding, { readonly _tag: "RawReferenceInRepository" }>
  /**
   * The encoded side of the `RawReferenceInRepository` case.
   *
   * @category models
   */
  export namespace RawReferenceInRepository {
    /**
     * Fields carried by the encoded representation.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "RawReferenceInRepository"
      readonly file: string
      readonly path: string
    }
  }
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link StoreFinding} for the schema that checks the five kinds of store finding
   * @category models
   */
  export type Encoded =
    | Undecodable.Encoded
    | UnknownFile.Encoded
    | RawFile.Encoded
    | SecretValue.Encoded
    | RawReferenceInRepository.Encoded
}

/**
 * One state of a walk, as a row of the states table
 *
 * @see {@link StateRow.Encoded} for fields such as `graph` and `id`
 * @category models
 */
export class StateRow extends S.Opaque<StateRow, { readonly brand: unique symbol }>()(
  S.Struct({
    graph: text.pipe(S.annotateKey({ description: "The graph file, relative to the store" })),
    id: text.pipe(S.annotateKey({ description: "The state's id" })),
    route: text.pipe(S.annotateKey({ description: "Its route template" })),
    overlayRole: S.OptionFromNullOr(text).pipe(
      S.annotateKey({ description: "The role of the dialog or menu open over the page; null when none is" })
    ),
    overlayName: S.OptionFromNullOr(S.String).pipe(
      S.annotateKey({ description: "The name of the dialog or menu open over the page; null when none is" })
    ),
    tabs: S.Array(text.pipe(S.annotateKey({ description: "A selected tab or pressed toggle" }))).pipe(
      S.annotateKey({ description: "The selected tabs and pressed toggles" })
    ),
    links: S.Array(text.pipe(S.annotateKey({ description: "A route the page links to" }))).pipe(
      S.annotateKey({ description: "The route templates the page links to" })
    ),
    seenAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the state was first recorded" }))
  }).pipe($I.annotate("StateRow", { description: "One state of a walk, as a row of the states table" }))
) {}
export declare namespace StateRow {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link StateRow} for the schema that checks input fields such as `graph` and `id`
   * @category models
   */
  export interface Encoded {
    readonly graph: string
    readonly id: string
    readonly route: string
    readonly overlayRole: string | null
    readonly overlayName: string | null
    readonly tabs: ReadonlyArray<string>
    readonly links: ReadonlyArray<string>
    readonly seenAt: string
  }
}

/**
 * One action of a walk, as a row of the transitions table
 *
 * @see {@link TransitionRow.Encoded} for fields such as `graph` and `fromState`
 * @category models
 */
export class TransitionRow extends S.Opaque<TransitionRow, { readonly brand: unique symbol }>()(
  S.Struct({
    graph: text.pipe(S.annotateKey({ description: "The graph file, relative to the store" })),
    fromState: text.pipe(S.annotateKey({ description: "The id of the state the action was taken in" })),
    toState: text.pipe(S.annotateKey({ description: "The id of the state it led to" })),
    action: text.pipe(S.annotateKey({ description: "What the agent did, as the control's role and name" }))
  }).pipe($I.annotate("TransitionRow", { description: "One action of a walk, as a row of the transitions table" }))
) {}
export declare namespace TransitionRow {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link TransitionRow} for the schema that checks input fields such as `graph` and `fromState`
   * @category models
   */
  export interface Encoded {
    readonly graph: string
    readonly fromState: string
    readonly toState: string
    readonly action: string
  }
}

/**
 * One component, in one variant and one state, on one route, as a row of the components table
 *
 * @see {@link ComponentRow.Encoded} for fields such as `report` and `component`
 * @category models
 */
export class ComponentRow extends S.Opaque<ComponentRow, { readonly brand: unique symbol }>()(
  S.Struct({
    report: text.pipe(S.annotateKey({ description: "The components report, relative to the store" })),
    component: text.pipe(S.annotateKey({ description: "The component's name" })),
    rule: text.pipe(S.annotateKey({ description: "The selector of the rule that found it" })),
    variant: S.String.pipe(
      S.annotateKey({ description: "Its variant attributes as JSON text, keys sorted; `{}` when it has none" })
    ),
    state: text.pipe(S.annotateKey({ description: "Rest, Hover or Focus" })),
    route: text.pipe(S.annotateKey({ description: "The path of the page it was found on" })),
    fiber: S.OptionFromNullOr(text).pipe(
      S.annotateKey({ description: "The readable React name above it; null when there was none" })
    ),
    shot: text.pipe(S.annotateKey({ description: "Its screenshot's path, outside every repository" })),
    shotSha256: hash.pipe(S.annotateKey({ description: "SHA-256 of the screenshot" }))
  }).pipe(
    $I.annotate("ComponentRow", {
      description: "One component, in one variant and one state, on one route, as a row of the components table"
    })
  )
) {}
export declare namespace ComponentRow {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link ComponentRow} for the schema that checks input fields such as `report` and `component`
   * @category models
   */
  export interface Encoded {
    readonly report: string
    readonly component: string
    readonly rule: string
    readonly variant: string
    readonly state: string
    readonly route: string
    readonly fiber: string | null
    readonly shot: string
    readonly shotSha256: string
  }
}

/**
 * One HTTP operation of an OpenAPI document, as a row of the operations table
 *
 * @see {@link OperationRow.Encoded} for fields such as `document` and `method`
 * @category models
 */
export class OperationRow extends S.Opaque<OperationRow, { readonly brand: unique symbol }>()(
  S.Struct({
    document: text.pipe(S.annotateKey({ description: "The OpenAPI document, relative to the store" })),
    method: text.pipe(S.annotateKey({ description: "The method, upper case" })),
    path: text.pipe(S.annotateKey({ description: "The path, as the document writes it" })),
    responses: S.Array(text.pipe(S.annotateKey({ description: "A response status the document lists" }))).pipe(
      S.annotateKey({ description: "The response statuses the document lists, sorted" })
    )
  }).pipe(
    $I.annotate("OperationRow", {
      description: "One HTTP operation of an OpenAPI document, as a row of the operations table"
    })
  )
) {}
export declare namespace OperationRow {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link OperationRow} for the schema that checks input fields such as `document` and `method`
   * @category models
   */
  export interface Encoded {
    readonly document: string
    readonly method: string
    readonly path: string
    readonly responses: ReadonlyArray<string>
  }
}

/**
 * The shape of one body of one operation, as a row of the shapes table
 *
 * @see {@link ShapeRow.Encoded} for fields such as `name` and `operation`
 * @category models
 */
export class ShapeRow extends S.Opaque<ShapeRow, { readonly brand: unique symbol }>()(
  S.Struct({
    name: text.pipe(S.annotateKey({ description: "The name of the root schema" })),
    operation: text.pipe(S.annotateKey({ description: "Method and route" })),
    part: text.pipe(S.annotateKey({ description: "Request or Response" })),
    samples: count.pipe(S.annotateKey({ description: "Bodies the shape was inferred from" })),
    jsonSchema: text.pipe(S.annotateKey({ description: "The JSON Schema file, relative to the store" })),
    effectSchema: text.pipe(S.annotateKey({ description: "The Effect Schema module, relative to the store" })),
    schema: text.pipe(S.annotateKey({ description: "The JSON Schema itself, as JSON text" }))
  }).pipe(
    $I.annotate("ShapeRow", { description: "The shape of one body of one operation, as a row of the shapes table" })
  )
) {}
export declare namespace ShapeRow {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link ShapeRow} for the schema that checks input fields such as `name` and `operation`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly operation: string
    readonly part: string
    readonly samples: number
    readonly jsonSchema: string
    readonly effectSchema: string
    readonly schema: string
  }
}

/**
 * The five tables map validate rebuilds from the store and map query loads into DuckDB
 *
 * @see {@link StoreTables.Encoded} for fields such as `states` and `transitions`
 * @category models
 */
export class StoreTables extends S.Opaque<StoreTables, { readonly brand: unique symbol }>()(
  S.Struct({
    states: S.Array(StateRow).pipe(S.annotateKey({ description: "Every state of every graph" })),
    transitions: S.Array(TransitionRow).pipe(S.annotateKey({ description: "Every action of every graph" })),
    components: S.Array(ComponentRow).pipe(S.annotateKey({ description: "Every entry of every components report" })),
    operations: S.Array(OperationRow).pipe(S.annotateKey({ description: "Every operation of every OpenAPI document" })),
    shapes: S.Array(ShapeRow).pipe(S.annotateKey({ description: "Every shape of every shapes report" }))
  }).pipe(
    $I.annotate("StoreTables", {
      description: "The five tables map validate rebuilds from the store and map query loads into DuckDB"
    })
  )
) {}
export declare namespace StoreTables {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link StoreTables} for the schema that checks input fields such as `states` and `transitions`
   * @category models
   */
  export interface Encoded {
    readonly states: ReadonlyArray<StateRow.Encoded>
    readonly transitions: ReadonlyArray<TransitionRow.Encoded>
    readonly components: ReadonlyArray<ComponentRow.Encoded>
    readonly operations: ReadonlyArray<OperationRow.Encoded>
    readonly shapes: ReadonlyArray<ShapeRow.Encoded>
  }
}

/**
 * An OpenAPI document as map shapes writes it: the paths are read, every other field is kept
 *
 * @see {@link OpenApiDocument.Encoded} for the `openapi` and `paths` fields
 * @category models
 */
export class OpenApiDocument extends S.Opaque<OpenApiDocument, { readonly brand: unique symbol }>()(
  S.StructWithRest(
    S.Struct({
      openapi: text.pipe(S.annotateKey({ description: "The OpenAPI version" })),
      paths: S.Record(S.String, S.Record(S.String, S.Json)).pipe(
        S.annotateKey({ description: "Each path with its operations by method" })
      )
    }),
    [S.Record(S.String, S.Json)]
  ).pipe(
    $I.annotate("OpenApiDocument", {
      description: "An OpenAPI document as map shapes writes it: the paths are read, every other field is kept"
    })
  )
) {}
export declare namespace OpenApiDocument {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link OpenApiDocument} for the schema that checks input fields such as `openapi` and `paths`
   * @category models
   */
  export interface Encoded {
    readonly openapi: string
    readonly paths: { readonly [path: string]: { readonly [method: string]: S.Json } }
    readonly [key: string]: S.Json
  }
}

/**
 * What map validate printed: the store, how many files it read, where it wrote the tables and the manifest, and every
 * finding
 *
 * @see {@link StoreValidation.Encoded} for fields such as `target` and `store`
 * @category models
 */
export class StoreValidation extends S.Opaque<StoreValidation, { readonly brand: unique symbol }>()(
  S.Struct({
    target: text.pipe(S.annotateKey({ description: "The target file's id" })),
    store: text.pipe(S.annotateKey({ description: "The store: the target's map folder" })),
    files: count.pipe(S.annotateKey({ description: "Files read in the store, the tables and manifest aside" })),
    rows: count.pipe(S.annotateKey({ description: "Rows written to the tables, all five together" })),
    raw: count.pipe(S.annotateKey({ description: "Raw files the manifest names" })),
    tracked: count.pipe(S.annotateKey({ description: "Tracked files of the repository read" })),
    written: S.Boolean.pipe(
      S.annotateKey({ description: "True when the tables and the manifest were written: only when nothing was found" })
    ),
    findings: S.Array(StoreFinding).pipe(S.annotateKey({ description: "Every finding; none when the store passes" }))
  }).pipe(
    $I.annotate("StoreValidation", {
      description:
        "What map validate printed: the store, how many files it read, where it wrote the tables and the manifest, and every finding"
    })
  )
) {
  static readonly FromJson = S.fromJsonString(StoreValidation, { space: 2 }).pipe(
    withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) }))
  )
}
export declare namespace StoreValidation {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link StoreValidation} for the schema that checks input fields such as `target` and `store`
   * @category models
   */
  export interface Encoded {
    readonly target: string
    readonly store: string
    readonly files: number
    readonly rows: number
    readonly raw: number
    readonly tracked: number
    readonly written: boolean
    readonly findings: ReadonlyArray<StoreFinding.Encoded>
  }
}

/**
 * The store could not be read or written, or a query could not run
 *
 * @see {@link StoreError.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class StoreError extends S.TaggedError<StoreError, { readonly brand: unique symbol }>($I.id("StoreError"))(
  "StoreError",
  { message: text.pipe(S.annotateKey({ description: "What failed, without store or capture data" })) },
  { description: "The store could not be read or written, or a query could not run" }
) {
  /** The diagnostic rendered by the CLI on standard error. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}
export declare namespace StoreError {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link StoreError} for the schema that checks the `StoreError` record
   * @category models
   */
  export interface Encoded {
    readonly _tag: "StoreError"
    readonly message: string
  }
}

/**
 * map validate found something wrong with the store
 *
 * **Details**
 *
 * The report printed before it lists each finding.
 *
 * @see {@link StoreInvalid.Encoded} for the `_tag` and `findings` fields
 * @category errors
 */
export class StoreInvalid extends S.TaggedError<StoreInvalid, { readonly brand: unique symbol }>($I.id("StoreInvalid"))(
  "StoreInvalid",
  { findings: count.pipe(S.annotateKey({ description: "How many findings the report lists" })) },
  { description: "map validate found something wrong with the store" }
) {
  /** The diagnostic rendered by the CLI on standard error. */
  override get [CliError.userMessage](): string {
    return `The store fails validation: ${this.findings} finding${this.findings === 1 ? "" : "s"}, listed above.`
  }
}
export declare namespace StoreInvalid {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link StoreInvalid} for the schema that checks the `_tag` and `findings` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "StoreInvalid"
    readonly findings: number
  }
}
