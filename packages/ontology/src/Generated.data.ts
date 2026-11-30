/**
 * The three generated files (report 14 section 8): what each holds, where it is committed, and its exact text. The
 * write script puts these texts on disk, gate 1 compares them with what is committed, gate 2 reads them back, and
 * gate 3 says what they may hold.
 *
 * Do not break: the texts come from the kernel's vocabulary and the thread's graph and from nothing else. Every path
 * is relative to the repository or to this package; no date, host, home path or commit enters a file.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { FileKind } from "./Constructs.rules.ts"
import { Triple } from "./Graph.schema.ts"
import type { LiftRefused } from "./Lift.rules.ts"
import { ProjectContext, Projection, graphProjection, owlProjection, skosProjection } from "./Project.rules.ts"
import { threadContext, threadGraph } from "./Thread.rules.ts"
import type { TurtleRefused } from "./Turtle.rules.ts"
import type { WriteRefused } from "./Write.rules.ts"
import { writeTurtle } from "./Write.rules.ts"
import { $OntologyId } from "./internal/identity.ts"

const $I = $OntologyId.create("Generated")

/** The module every term comes from, as the files' first line names it. */
const vocabularySource = "packages/kernel/src/Terms.vocab.ts"

/** The graph file's two sources, as its first line names them. */
const graphSources =
  "packages/ontology/fixtures/cq/CQ-P06.fixture.ttl and packages/ontology/fixtures/cq/CQ-P06.members.json"

/** One generated file: which of the three it is, its path in this package, its triples and its text. */
export class GeneratedFile extends S.Opaque<GeneratedFile, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: FileKind.pipe(S.annotateKey({ description: "Which file is generated" })),
    path: S.String.pipe(S.annotateKey({ description: "The destination in the package" })),
    triples: S.Array(Triple.annotateKey({ description: "One statement of the file" }).pipe(S.Opaque<Triple>())).pipe(
      S.annotateKey({ description: "The triples the file states" })
    ),
    text: S.String.pipe(S.annotateKey({ description: "The exact file contents" }))
  }).pipe($I.annoteSchema("GeneratedFile", { description: "A generated Turtle file and its destination" }))
) {}
/** `GeneratedFile` on the wire. */
export declare namespace GeneratedFile {
  export interface Encoded {
    readonly kind: FileKind.Encoded
    readonly path: string
    readonly triples: ReadonlyArray<Triple.Encoded>
    readonly text: string
  }
}

const fileOf: {
  (path: string, projection: Projection): (kind: FileKind) => Effect.Effect<GeneratedFile, WriteRefused>
  (kind: FileKind, path: string, projection: Projection): Effect.Effect<GeneratedFile, WriteRefused>
} = dual(
  3,
  Effect.fnUntraced(function* (
    kind: FileKind,
    path: string,
    projection: Projection
  ): Effect.fn.Return<GeneratedFile, WriteRefused> {
    const text = yield* writeTurtle(projection)
    return GeneratedFile.make({ kind, path, triples: Projection.triplesOf(projection), text })
  })
)

/**
 * The three files as the projector and the writer make them now: the OWL file, the SKOS file and the thread's graph.
 *
 * @example generatedFiles() // [inventory.owl.ttl, inventory.skos.ttl, fixtures/CQ-P06.graph.ttl]
 */
export const generatedFiles = Effect.fnUntraced(function* (): Effect.fn.Return<
  readonly [GeneratedFile, GeneratedFile, GeneratedFile],
  S.SchemaError | LiftRefused | TurtleRefused | WriteRefused
> {
  const context = yield* Effect.map(threadContext, ProjectContext.make)
  const graph = yield* threadGraph()
  const owl = yield* fileOf("owl", "generated/inventory.owl.ttl", owlProjection(context, vocabularySource))
  const skos = yield* fileOf("skos", "generated/inventory.skos.ttl", skosProjection(context, vocabularySource))
  const fixture = yield* fileOf(
    "graph",
    "generated/fixtures/CQ-P06.graph.ttl",
    graphProjection(context, graphSources, graph)
  )
  return [owl, skos, fixture] as const
})
