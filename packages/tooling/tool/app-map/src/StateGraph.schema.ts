/**
 * The state graph the `explorer` skill writes: each state of a walked app, and the action that led from one to the
 * next.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as S from "effect/Schema"
import * as CliError from "effect/cli/CliError"

import { $I } from "./internal/identity.ts"

const text = S.NonEmptyString
const sha256 = S.String.check(S.isPattern(/^[a-f0-9]{64}$/))

/**
 * A state's identifier: the first sixteen hex digits of the SHA-256 of its route, overlay, tabs and snapshot hash
 *
 * @see {@link StateId.Encoded} for the state id supplied as a string
 * @category models
 */
export const StateId = S.String.check(S.isPattern(/^[a-f0-9]{16}$/)).pipe(
  $I.annotate("StateId", {
    description:
      "A state's identifier: the first sixteen hex digits of the SHA-256 of its route, overlay, tabs and snapshot hash"
  })
)
export type StateId = typeof StateId.Type
export declare namespace StateId {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link StateId} for the schema that checks the state id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A route template: a path whose id segments read `:name`, with no query or fragment
 *
 * @see {@link RouteTemplate.Encoded} for the route template supplied as a string
 * @category models
 */
export const RouteTemplate = S.String.check(S.isPattern(/^\/(?:[^/?#\s]+(?:\/[^/?#\s]+)*)?$/)).pipe(
  $I.annotate("RouteTemplate", {
    description: "A route template: a path whose id segments read `:name`, with no query or fragment"
  })
)
export type RouteTemplate = typeof RouteTemplate.Type
export declare namespace RouteTemplate {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link RouteTemplate} for the schema that checks the route template supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The dialog, alert dialog or menu open over a page, by its accessible role and name
 *
 * @see {@link Overlay.Encoded} for the `role` and `name` fields
 * @category models
 */
export class Overlay extends S.Opaque<Overlay, { readonly brand: unique symbol }>()(
  S.Struct({
    role: text.pipe(S.annotateKey({ description: "Its accessible role, as the snapshot writes it" })),
    name: S.String.pipe(S.annotateKey({ description: "Its accessible name; empty when it has none" }))
  }).pipe(
    $I.annotate("Overlay", {
      description: "The dialog, alert dialog or menu open over a page, by its accessible role and name"
    })
  )
) {}
export declare namespace Overlay {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link Overlay} for the schema that checks input fields such as `role` and `name`
   * @category models
   */
  export interface Encoded {
    readonly role: string
    readonly name: string
  }
}

/**
 * A raw accessibility snapshot, kept outside every repository, by its path and hash
 *
 * @see {@link SnapshotFile.Encoded} for the `path` and `sha256` fields
 * @category models
 */
export class SnapshotFile extends S.Opaque<SnapshotFile, { readonly brand: unique symbol }>()(
  S.Struct({
    path: text.pipe(S.annotateKey({ description: "Absolute path of the snapshot file, outside every repository" })),
    sha256: sha256.pipe(S.annotateKey({ description: "SHA-256 of the file's bytes" }))
  }).pipe(
    $I.annotate("SnapshotFile", {
      description: "A raw accessibility snapshot, kept outside every repository, by its path and hash"
    })
  )
) {}
export declare namespace SnapshotFile {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link SnapshotFile} for the schema that checks input fields such as `path` and `sha256`
   * @category models
   */
  export interface Encoded {
    readonly path: string
    readonly sha256: string
  }
}

/**
 * One state of a walked app: its route template, the overlay or tabs open, and the hash of its normalised snapshot
 *
 * **Details**
 *
 * Two visits whose route, overlay, tabs and normalised snapshot agree are one state. The links are the route
 * templates the snapshot links to, so `map routes` can name a route the walk saw but did not follow.
 *
 * @see {@link GraphState.Encoded} for fields such as `id` and `route`
 * @category models
 */
export class GraphState extends S.Opaque<GraphState, { readonly brand: unique symbol }>()(
  S.Struct({
    id: StateId.pipe(S.annotateKey({ description: "Derived from the route, overlay, tabs and snapshot hash" })),
    route: RouteTemplate.pipe(S.annotateKey({ description: "The page's route template" })),
    overlay: Overlay.pipe(
      S.annotateKey({ description: "The dialog or menu open, when one is" }),
      S.OptionFromOptionalKey
    ),
    tabs: S.Array(text.pipe(S.annotateKey({ description: "A selected tab's or pressed toggle's name" }))).pipe(
      S.annotateKey({ description: "The selected tabs and pressed toggle buttons, digits written as 0, sorted" })
    ),
    hash: sha256.pipe(S.annotateKey({ description: "SHA-256 of the normalised snapshot" })),
    snapshot: SnapshotFile.pipe(S.annotateKey({ description: "The raw snapshot the state was read from" })),
    links: S.Array(RouteTemplate.pipe(S.annotateKey({ description: "A route the page links to" }))).pipe(
      S.annotateKey({ description: "Route templates the snapshot links to, sorted" })
    ),
    seenAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the state was first recorded" }))
  }).pipe(
    $I.annotate("GraphState", {
      description:
        "One state of a walked app: its route template, the overlay or tabs open, and the hash of its normalised snapshot"
    })
  )
) {}
export declare namespace GraphState {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link GraphState} for the schema that checks input fields such as `id` and `route`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly route: string
    readonly overlay?: Overlay.Encoded
    readonly tabs: ReadonlyArray<string>
    readonly hash: string
    readonly snapshot: SnapshotFile.Encoded
    readonly links: ReadonlyArray<string>
    readonly seenAt: string
  }
}

/**
 * One action of the walk, from the state it was taken in to the state it led to
 *
 * @see {@link Transition.Encoded} for fields such as `from` and `to`
 * @category models
 */
export class Transition extends S.Opaque<Transition, { readonly brand: unique symbol }>()(
  S.Struct({
    from: StateId.pipe(S.annotateKey({ description: "The state the action was taken in" })),
    to: StateId.pipe(S.annotateKey({ description: "The state it led to" })),
    action: text.pipe(S.annotateKey({ description: "What the agent did, in words: the control's role and name" }))
  }).pipe(
    $I.annotate("Transition", {
      description: "One action of the walk, from the state it was taken in to the state it led to"
    })
  )
) {}
export declare namespace Transition {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link Transition} for the schema that checks input fields such as `from` and `to`
   * @category models
   */
  export interface Encoded {
    readonly from: string
    readonly to: string
    readonly action: string
  }
}

/**
 * The state graph of one walk of a target app
 *
 * **Details**
 *
 * Every state id is unique, and every transition joins two states of the graph. It lives in the target's map
 * folder, outside every repository; only `map state` writes it.
 *
 * @see {@link StateGraph.Encoded} for fields such as `target` and `driver`
 * @category models
 */
export class StateGraph extends S.Opaque<StateGraph, { readonly brand: unique symbol }>()(
  S.Struct({
    target: text.pipe(S.annotateKey({ description: "The target file's id" })),
    driver: text.pipe(S.annotateKey({ description: "The driver that walked the app, with its version" })),
    harness: text.pipe(S.annotateKey({ description: "The agent harness that steered it, with its version" })),
    states: S.Array(GraphState.pipe(S.annotateKey({ description: "One state" }))).pipe(
      S.annotateKey({ description: "The states, in the order they were first seen" })
    ),
    transitions: S.Array(Transition.pipe(S.annotateKey({ description: "One transition" }))).pipe(
      S.annotateKey({ description: "The transitions, each once, in the order they were first taken" })
    )
  }).pipe(
    S.check(
      S.makeFilter(
        (graph: { readonly states: ReadonlyArray<{ readonly id: string }> }) =>
          HashSet.size(HashSet.fromIterable(A.map(graph.states, (state) => state.id))) === graph.states.length,
        { title: "Unique states", description: "Every state id appears once." }
      ),
      S.makeFilter(
        (graph: {
          readonly states: ReadonlyArray<{ readonly id: string }>
          readonly transitions: ReadonlyArray<{ readonly from: string; readonly to: string }>
        }) => {
          const ids = HashSet.fromIterable(A.map(graph.states, (state) => state.id))
          return A.every(graph.transitions, (step) => HashSet.has(ids, step.from) && HashSet.has(ids, step.to))
        },
        { title: "Joined transitions", description: "Every transition joins two states of the graph." }
      )
    ),
    $I.annotate("StateGraph", { description: "The state graph of one walk of a target app" })
  )
) {}
export declare namespace StateGraph {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link StateGraph} for the schema that checks input fields such as `target` and `driver`
   * @category models
   */
  export interface Encoded {
    readonly target: string
    readonly driver: string
    readonly harness: string
    readonly states: ReadonlyArray<GraphState.Encoded>
    readonly transitions: ReadonlyArray<Transition.Encoded>
  }
}

/**
 * What `map state` printed: the state read, whether it was new to the graph, and the graph's file
 *
 * @see {@link StateReceipt.Encoded} for fields such as `state` and `added`
 * @category models
 */
export class StateReceipt extends S.Opaque<StateReceipt, { readonly brand: unique symbol }>()(
  S.Struct({
    state: GraphState.pipe(S.annotateKey({ description: "The state read from the snapshot" })),
    added: S.Boolean.pipe(S.annotateKey({ description: "True when the graph did not hold it before" })),
    states: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "How many states the graph holds now" })
    ),
    graph: text.pipe(S.annotateKey({ description: "The graph file" }))
  }).pipe(
    $I.annotate("StateReceipt", {
      description: "What `map state` printed: the state read, whether it was new to the graph, and the graph's file"
    })
  )
) {}
export declare namespace StateReceipt {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link StateReceipt} for the schema that checks input fields such as `state` and `added`
   * @category models
   */
  export interface Encoded {
    readonly state: GraphState.Encoded
    readonly added: boolean
    readonly states: number
    readonly graph: string
  }
}

/**
 * `map state` or `map routes` could not read or write the state graph
 *
 * @see {@link StateGraphError.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class StateGraphError extends S.TaggedError<StateGraphError, { readonly brand: unique symbol }>(
  $I.id("StateGraphError")
)(
  "StateGraphError",
  { message: text.pipe(S.annotateKey({ description: "What failed, without snapshot or page data" })) },
  { description: "`map state` or `map routes` could not read or write the state graph" }
) {
  /** The diagnostic rendered by the CLI on standard error. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}
export declare namespace StateGraphError {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link StateGraphError} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "StateGraphError"
    readonly message: string
  }
}
