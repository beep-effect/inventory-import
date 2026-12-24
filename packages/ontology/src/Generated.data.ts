/**
 * The three generated files (report 14 section 8): what each holds, where it is committed, and its exact text. The
 * write script puts these texts on disk, gate 1 compares them with what is committed, gate 2 reads them back, and
 * gate 3 says what they may hold.
 *
 * **Details**
 *
 * Do not break: the texts come from the kernel's vocabulary and the thread's graph and from nothing else. Every path
 * is relative to the repository or to this package; no date, host, home path or commit enters a file.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { withStatics } from "@beep/schema/SchemaUtils"

import { FileKind } from "./Constructs.rules.ts"
import { Triple } from "./Graph.schema.ts"
import type { LiftRefused } from "./Lift.rules.ts"
import { ProjectContext, Projection, graphProjection, owlProjection, skosProjection } from "./Project.rules.ts"
import { threadContext, threadGraph } from "./Thread.rules.ts"
import type { TurtleRefused } from "./Turtle.rules.ts"
import type { WriteRefused } from "./Write.rules.ts"
import { writeTurtle } from "./Write.rules.ts"
import { $I } from "./internal/identity.ts"

/** The module every term comes from, as the files' first line names it. */
const vocabularySource = "packages/kernel/src/Terms.vocab.ts"

/** The graph file's two sources, as its first line names them. */
const graphSources =
  "packages/ontology/fixtures/cq/CQ-P06.fixture.ttl and packages/ontology/fixtures/cq/CQ-P06.members.json"

const destinations = {
  Owl: "generated/inventory.owl.ttl",
  Skos: "generated/inventory.skos.ttl",
  Graph: "generated/fixtures/CQ-P06.graph.ttl"
} as const

const fileContents = {
  triples: S.Array(Triple.annotateKey({ description: "One statement of the file" }).pipe(S.Opaque<Triple>())).pipe(
    S.annotateKey({ description: "The triples the file states" })
  ),
  text: S.String.pipe(S.annotateKey({ description: "The exact file contents" }))
}

class OwlFile extends S.Opaque<OwlFile, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Owl"),
    // literal-case: the generated file's repository path
    path: S.tag(destinations.Owl).pipe(S.annotateKey({ description: "The destination in the package" })),
    ...fileContents
  }).pipe($I.annotate("OwlFile", { description: "The generated OWL ontology" }))
) {}

class SkosFile extends S.Opaque<SkosFile, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Skos"),
    // literal-case: the generated file's repository path
    path: S.tag(destinations.Skos).pipe(S.annotateKey({ description: "The destination in the package" })),
    ...fileContents
  }).pipe($I.annotate("SkosFile", { description: "The generated SKOS taxonomy" }))
) {}

class GraphFile extends S.Opaque<GraphFile, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Graph"),
    // literal-case: the generated file's repository path
    path: S.tag(destinations.Graph).pipe(S.annotateKey({ description: "The destination in the package" })),
    ...fileContents
  }).pipe($I.annotate("GraphFile", { description: "The generated competency-question graph" }))
) {}

/**
 * A generated Turtle file and its destination
 *
 * **Details**
 *
 * One generated file: which of the three it is, its path in this package, its triples and its text.
 *
 * A generated Turtle file.
 *
 * @see {@link GeneratedFile.Encoded} for input fields such as `kind` and `path`
 * @category models
 */
export const GeneratedFile = FileKind.mapMembers(() => Tuple.make(OwlFile, SkosFile, GraphFile)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("GeneratedFile", { description: "A generated Turtle file and its destination" }),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema)
  }))
)

export type GeneratedFile = typeof GeneratedFile.Type
export declare namespace GeneratedFile {
  /**
   * `GeneratedFile` on the wire.
   *
   * @see {@link GeneratedFile} for the schema that checks input fields such as `kind` and `path`
   * @category models
   */
  export type Encoded = {
    readonly [Kind in FileKind]: {
      readonly kind: Kind
      readonly path: (typeof destinations)[Kind]
      readonly triples: ReadonlyArray<Triple.Encoded>
      readonly text: string
    }
  }[FileKind]
}

const fileOf: {
  (projection: Projection): (kind: FileKind) => Effect.Effect<GeneratedFile, WriteRefused>
  (kind: FileKind, projection: Projection): Effect.Effect<GeneratedFile, WriteRefused>
} = dual(
  2,
  Effect.fnUntraced(function* (kind: FileKind, projection: Projection): Effect.fn.Return<GeneratedFile, WriteRefused> {
    const text = yield* writeTurtle(projection)
    return GeneratedFile.cases[kind].make({ triples: Projection.triplesOf(projection), text })
  })
)

/**
 * The three files as the projector and the writer make them now: the OWL file, the SKOS file and the thread's graph.
 *
 * **Example** (Generating the OWL, SKOS, and fixture graph files)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as A from "effect/Array"
 * import { generatedFiles } from "./Generated.data.ts"
 *
 * const files = await Effect.runPromise(generatedFiles())
 * A.map(files, (file) => file.path) // => ["generated/inventory.owl.ttl", "generated/inventory.skos.ttl", "generated/fixtures/CQ-P06.graph.ttl"]
 * ```
 *
 * @category programs
 */
export const generatedFiles = Effect.fnUntraced(function* (): Effect.fn.Return<
  readonly [GeneratedFile, GeneratedFile, GeneratedFile],
  S.SchemaError | LiftRefused | TurtleRefused | WriteRefused
> {
  const context = yield* Effect.map(threadContext, ProjectContext.make)
  const graph = yield* threadGraph()
  const owl = yield* fileOf("Owl", owlProjection(context, vocabularySource))
  const skos = yield* fileOf("Skos", skosProjection(context, vocabularySource))
  const fixture = yield* fileOf("Graph", graphProjection(context, graphSources, graph))
  return [owl, skos, fixture] as const
})
