/**
 * The shapes the SHACL driver reads four untyped modules through: the RDF/JS data model and dataset factories of
 * `@rdfjs/data-model` and `@rdfjs/dataset`, the `Validator` of `shacl-engine`, and its SPARQL target resolvers. Each
 * is typed by what the driver hands it and reads back, no more.
 *
 * @packageDocumentation
 */

declare module "@rdfjs/data-model" {
  export interface NamedNode {
    readonly termType: "NamedNode"
    readonly value: string
  }

  export interface BlankNode {
    readonly termType: "BlankNode"
    readonly value: string
  }

  export interface DefaultGraph {
    readonly termType: "DefaultGraph"
    readonly value: ""
  }

  export interface Literal {
    readonly termType: "Literal"
    readonly value: string
    readonly language?: string
    readonly datatype: NamedNode
  }

  export interface Variable {
    readonly termType: "Variable"
    readonly value: string
  }

  export type Subject = NamedNode | BlankNode
  export type Object = NamedNode | BlankNode | Literal
  export type Graph = NamedNode | BlankNode | DefaultGraph
  export type Term = Subject | Object | Graph | Variable

  export interface Quad {
    readonly subject: Subject
    readonly predicate: NamedNode
    readonly object: Object
    readonly graph: Graph
  }

  export interface DataFactory {
    readonly namedNode: (value: string) => NamedNode
    readonly blankNode: (value: string) => BlankNode
    readonly defaultGraph: () => DefaultGraph
    readonly literal: (value: string, languageOrDatatype?: string | NamedNode) => Literal
    readonly quad: (subject: Subject, predicate: NamedNode, object: Object, graph?: Graph) => Quad
    readonly variable: (value: string) => Variable
  }

  const factory: DataFactory
  export default factory
}

declare module "@rdfjs/dataset" {
  import type { Quad } from "@rdfjs/data-model"

  export interface DatasetCore {
    readonly add: (quad: Quad) => DatasetCore
    readonly [Symbol.iterator]: () => IterableIterator<Quad>
  }

  export interface DatasetFactory {
    readonly dataset: (quads?: Iterable<Quad>) => DatasetCore
  }

  const factory: DatasetFactory
  export default factory
}

declare module "shacl-engine" {
  import type * as Effect from "effect/Effect"

  import type { DataFactory } from "@rdfjs/data-model"
  import type { DatasetCore, DatasetFactory } from "@rdfjs/dataset"

  export type ShaclEngineFactory = DataFactory & DatasetFactory

  export interface ValidatorOptions {
    readonly factory: ShaclEngineFactory
    readonly targetResolvers: unknown
  }

  // The report is read only through `Effect.tryPromise`, so its type is the one that slot takes.
  type ValidationReport = ReturnType<Parameters<typeof Effect.promise<unknown>>[0]>

  export class Validator {
    constructor(shapes: DatasetCore, options: ValidatorOptions)
    validate(input: { readonly dataset: DatasetCore }): ValidationReport
  }
}

declare module "shacl-engine/sparql.js" {
  export const targetResolvers: unknown
}
