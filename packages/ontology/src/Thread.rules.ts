/**
 * The thread's graph (report 14 section 4.4): `graphOf` puts the lifted triples of a record's rows beside a
 * hand-written text, and `threadGraph` is `graphOf` given the kernel's `Member`, the two committed member rows and the
 * committed hand-written fixture, twenty-four triples.
 *
 * **Details**
 *
 * Do not break: nothing is added to a graph between the lift and the question. Every triple `graphOf` returns is one
 * `lift` returned for a decoded row or one the hand-written text states; a guard of gate 8 holds it to that, so a
 * `threadGraph` that wrote a grant itself fails there. This file is the one place that says which class is the tenant
 * and which prefix the marks carry.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { Vocabulary } from "@beep/vocabulary/Model"

import { Member } from "@inventory/kernel/Member"
import { vocabulary } from "@inventory/kernel/Terms"

import handWritten from "../fixtures/cq/CQ-P06.fixture.ttl?raw"
import members from "../fixtures/cq/CQ-P06.members.json" with { type: "json" }
import type { Triple } from "./Graph.schema.ts"
import type { LiftRefused } from "./Lift.rules.ts"
import { LiftContext, lift } from "./Lift.rules.ts"
import type { TurtleRefused } from "./Turtle.rules.ts"
import { readTurtle } from "./Turtle.rules.ts"

const strict = { onExcessProperty: "error", errors: "all" } as const

/**
 * What the thread's lifts are given: the kernel's vocabulary, decoded strictly, the prefix `inv` its marks carry,
 * `Tenant`, the class a record's organization is an instance of, and no organization beside the rows: each `Member`
 * names its own.
 *
 * @category programs
 */
export const threadContext = Effect.map(S.decodeEffect(Vocabulary, strict)(vocabulary), (decoded) =>
  LiftContext.make({
    vocabulary: decoded,
    prefix: "inv",
    tenant: "Tenant",
    organization: O.none()
  })
)

/**
 * A graph from rows and a hand-written text: each row is decoded through `record` and lifted, and the text's triples
 * follow the lifted ones. It fails when a row does not decode, a mark cannot be followed, or the text is no graph.
 *
 * @category converting
 */
export const graphOf: {
  /**
   * Data-last. Combining member rows with a Turtle fixture.
   *
   * **Example** (Combining member rows with a Turtle fixture)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { Member } from "@inventory/kernel/Member"
   * import { graphOf, threadContext, threadHandWritten, threadRows } from "./Thread.rules.ts"
   *
   * const context = await Effect.runPromise(threadContext)
   * const graph = await Effect.runPromise(graphOf(Member, threadRows, threadHandWritten)(context))
   * graph.length // => 24
   * ```
   */
  <Record extends S.Top & { readonly EncodingServices: never }>(
    record: Record,
    rows: ReadonlyArray<unknown>,
    text: string
  ): (
    context: LiftContext
  ) => Effect.Effect<ReadonlyArray<Triple>, S.SchemaError | LiftRefused | TurtleRefused, Record["DecodingServices"]>
  /**
   * Data-first. Combining member rows with a Turtle fixture.
   *
   * **Example** (Combining member rows with a Turtle fixture)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { Member } from "@inventory/kernel/Member"
   * import { graphOf, threadContext, threadHandWritten, threadRows } from "./Thread.rules.ts"
   *
   * const context = await Effect.runPromise(threadContext)
   * const graph = await Effect.runPromise(graphOf(context, Member, threadRows, threadHandWritten))
   * graph.length // => 24
   * ```
   */
  <Record extends S.Top & { readonly EncodingServices: never }>(
    context: LiftContext,
    record: Record,
    rows: ReadonlyArray<unknown>,
    text: string
  ): Effect.Effect<ReadonlyArray<Triple>, S.SchemaError | LiftRefused | TurtleRefused, Record["DecodingServices"]>
} = dual(
  4,
  Effect.fnUntraced(function* <Record extends S.Top & { readonly EncodingServices: never }>(
    context: LiftContext,
    record: Record,
    rows: ReadonlyArray<unknown>,
    text: string
  ): Effect.fn.Return<ReadonlyArray<Triple>, S.SchemaError | LiftRefused | TurtleRefused, Record["DecodingServices"]> {
    const decode = S.decodeUnknownEffect(record, strict)
    const lifted = yield* Effect.forEach(
      rows,
      (row) => Effect.flatMap(decode(row), (value) => lift(context, record, value)),
      { concurrency: 1 }
    )
    const written = yield* readTurtle(context.vocabulary.base, text)
    return [...A.flatten(lifted), ...written]
  })
)

/**
 * The hand-written part of the thread's graph, as committed: what no record holds.
 *
 * @category constants
 */
export const threadHandWritten: string = handWritten

/**
 * The thread's member rows, as committed and not yet decoded.
 *
 * @category constants
 */
export const threadRows: ReadonlyArray<unknown> = members

/**
 * The graph the thread's questions are asked of: the two committed member rows lifted, with the hand-written fixture.
 *
 * **Example** (Building the thread graph)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { threadGraph } from "./Thread.rules.ts"
 *
 * const graph = await Effect.runPromise(threadGraph())
 * graph.length // => 24
 * ```
 *
 * @category programs
 */
export const threadGraph = Effect.fnUntraced(function* (): Effect.fn.Return<
  ReadonlyArray<Triple>,
  S.SchemaError | LiftRefused | TurtleRefused
> {
  const context = yield* threadContext
  return yield* graphOf(context, Member, threadRows, threadHandWritten)
})
