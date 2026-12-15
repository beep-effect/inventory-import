/**
 * The shapes the canonicalization adapter reads `rdf-canonize` through, which ships no types: its RDF/JS-style quads,
 * the N-Quads reader and writer, and the `canonize` entry point the parity tests compare against.
 *
 * @packageDocumentation
 */

declare module "rdf-canonize" {
  import type * as Effect from "effect/Effect"

  export interface CanonizeNamedNode {
    readonly termType: "NamedNode"
    readonly value: string
  }

  export interface CanonizeBlankNode {
    readonly termType: "BlankNode"
    readonly value: string
  }

  export interface CanonizeDefaultGraph {
    readonly termType: "DefaultGraph"
    readonly value: ""
  }

  export interface CanonizeLiteral {
    readonly termType: "Literal"
    readonly value: string
    readonly datatype: CanonizeNamedNode
    readonly language?: string
  }

  export type CanonizeSubject = CanonizeNamedNode | CanonizeBlankNode
  export type CanonizeObject = CanonizeNamedNode | CanonizeBlankNode | CanonizeLiteral
  export type CanonizeGraph = CanonizeNamedNode | CanonizeBlankNode | CanonizeDefaultGraph

  export interface CanonizeQuad {
    readonly subject: CanonizeSubject
    readonly predicate: CanonizeNamedNode
    readonly object: CanonizeObject
    readonly graph: CanonizeGraph
  }

  export interface CanonizeOptions {
    readonly algorithm: "RDFC-1.0" | "URDNA2015"
    readonly inputFormat?: "application/n-quads"
    readonly format?: "application/n-quads"
    readonly maxWorkFactor?: number
    readonly maxDeepIterations?: number
    readonly rejectURDNA2015?: boolean
    readonly signal?: AbortSignal
  }

  // The canonical text is read only through `Effect.tryPromise`, so its type is the one that slot takes.
  type CanonicalText = ReturnType<Parameters<typeof Effect.promise<string>>[0]>

  export const NQuads: {
    parse(input: string): Array<CanonizeQuad>
    serialize(dataset: ReadonlyArray<CanonizeQuad>): string
    serializeQuad(quad: CanonizeQuad): string
  }

  export function canonize(input: ReadonlyArray<CanonizeQuad> | string, options: CanonizeOptions): CanonicalText
}
