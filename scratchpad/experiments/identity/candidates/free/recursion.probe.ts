/**
 * Recursion evidence for DESIGN.md: each class here compiles under the full profile. The one that does not (today's
 * `annoteKey` in the pipe form on a recursive field: TS2310) was written, its error recorded in DESIGN.md, and removed.
 *
 * @packageDocumentation
 */
import * as S from "effect/Schema"

import { $I as $Beep } from "@beep/identity/packages"

import { $I } from "./internal/identity.ts"

export interface NodeEncoded {
  readonly name: string
  readonly children: ReadonlyArray<NodeEncoded>
}

// A: S.Class, record annotation
export class NodeA extends S.Class<NodeA, { readonly brand: unique symbol }>($I.id("NodeA"))(
  {
    name: S.String,
    children: S.Array(S.suspend((): S.Codec<NodeA, NodeEncoded> => NodeA))
  },
  { description: "a" }
) {}

// C: the naive pipe form, a generic annotator as today's annoteSchema is written
const annoteSchema =
  <Sch extends S.Top>(annotations: S.Annotations.Bottom<Sch["Type"], Sch["~type.parameters"]>) =>
  (self: Sch): Sch["Rebuild"] =>
    self.annotate(annotations)

export class NodeC extends S.Class<NodeC, { readonly brand: unique symbol }>($I.id("NodeC"))(
  S.Struct({
    name: S.String,
    children: S.Array(S.suspend((): S.Codec<NodeC, NodeEncoded> => NodeC))
  }).pipe(annoteSchema({ description: "c" }))
) {}

// D: S.Class over a struct annotated with the record
export class NodeD extends S.Class<NodeD, { readonly brand: unique symbol }>($I.id("NodeD"))(
  S.Struct({
    name: S.String,
    children: S.Array(S.suspend((): S.Codec<NodeD, NodeEncoded> => NodeD))
  }).annotate({ description: "d" })
) {}

// E: today's real annoteSchema, whose result keeps the schema's statics through `Omit<Schema, ...>`
const $Today = $Beep.create("Probe")

export class NodeE extends S.Class<NodeE, { readonly brand: unique symbol }>($I.id("NodeE"))(
  S.Struct({
    name: S.String,
    children: S.Array(S.suspend((): S.Codec<NodeE, NodeEncoded> => NodeE))
  }).pipe($Today.annoteSchema("NodeE", { description: "e" }))
) {}

// F: a recursive field annotated with Effect's own key annotation, in the pipe form
export class NodeF extends S.Class<NodeF, { readonly brand: unique symbol }>($I.id("NodeF"))(
  {
    name: S.String,
    parent: S.suspend((): S.Codec<NodeF, NodeEncoded> => NodeF).pipe(S.annotateKey({ description: "f" })),
    children: S.Array(S.suspend((): S.Codec<NodeF, NodeEncoded> => NodeF))
  },
  { description: "f" }
) {}
