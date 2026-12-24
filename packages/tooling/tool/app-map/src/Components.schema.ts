/**
 * What `map components` writes: one entry per component, variant and state of a target app, each with the path and
 * hash of its screenshot outside the repository, the styles the browser computed for it, and the React name its
 * fiber gave, when it gave one.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as CliError from "effect/cli/CliError"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

const text = S.NonEmptyString
const count = S.Int.check(S.isGreaterThanOrEqualTo(0))
const hash = text.check(S.isPattern(/^[a-f0-9]{64}$/))
const route = text.check(S.isPattern(/^\/(?!\/)/))

/**
 * The state a component was shot in: at rest, with the pointer over it, or with the keyboard focus on it
 *
 * @see {@link ComponentState.Encoded} for the accepted component state values
 * @category models
 */
export const ComponentState = LiteralKit(["Rest", "Hover", "Focus"]).pipe(
  $I.annotate("ComponentState", {
    description:
      "The state a component was shot in: at rest, with the pointer over it, or with the keyboard focus on it"
  })
)
export type ComponentState = typeof ComponentState.Type
export declare namespace ComponentState {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link ComponentState} for the schema that checks the accepted component state values
   * @category models
   */
  export type Encoded = ComponentState
}

/**
 * A screenshot kept outside the repository
 *
 * @see {@link ComponentShot.Encoded} for the `path` and `sha256` fields
 * @category models
 */
export class ComponentShot extends S.Opaque<ComponentShot, { readonly brand: unique symbol }>()(
  S.Struct({
    path: text.pipe(S.annotateKey({ description: "Where the screenshot is, in the target's raw folder" })),
    sha256: hash.pipe(S.annotateKey({ description: "SHA-256 digest of the screenshot's bytes" }))
  }).pipe($I.annotate("ComponentShot", { description: "A screenshot kept outside the repository" }))
) {}
export declare namespace ComponentShot {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link ComponentShot} for the schema that checks input fields such as `path` and `sha256`
   * @category models
   */
  export interface Encoded {
    readonly path: string
    readonly sha256: string
  }
}

/**
 * The computed styles of one component in one state, the ones a design token is read from
 *
 * @see {@link ComponentStyles.Encoded} for fields such as `color` and `backgroundColor`
 * @category models
 */
export class ComponentStyles extends S.Opaque<ComponentStyles, { readonly brand: unique symbol }>()(
  S.Struct({
    color: S.String.pipe(S.annotateKey({ description: "Computed text colour" })),
    backgroundColor: S.String.pipe(S.annotateKey({ description: "Computed background colour" })),
    borderColor: S.String.pipe(S.annotateKey({ description: "Computed colour of the top border" })),
    borderRadius: S.String.pipe(S.annotateKey({ description: "Computed radius of the top-left corner" })),
    fontFamily: S.String.pipe(S.annotateKey({ description: "Computed font family list" })),
    fontSize: S.String.pipe(S.annotateKey({ description: "Computed font size" })),
    fontWeight: S.String.pipe(S.annotateKey({ description: "Computed font weight" })),
    padding: S.String.pipe(S.annotateKey({ description: "Computed padding shorthand" })),
    boxShadow: S.String.pipe(S.annotateKey({ description: "Computed box shadow" }))
  }).pipe(
    $I.annotate("ComponentStyles", {
      description: "The computed styles of one component in one state, the ones a design token is read from"
    })
  )
) {}
export declare namespace ComponentStyles {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link ComponentStyles} for the schema that checks input fields such as `color` and `backgroundColor`
   * @category models
   */
  export interface Encoded {
    readonly color: string
    readonly backgroundColor: string
    readonly borderColor: string
    readonly borderRadius: string
    readonly fontFamily: string
    readonly fontSize: string
    readonly fontWeight: string
    readonly padding: string
    readonly boxShadow: string
  }
}

/**
 * An element a component rule found on a page
 *
 * @see {@link FoundElement.Encoded} for fields such as `index` and `attributes`
 * @category models
 */
export class FoundElement extends S.Opaque<FoundElement, { readonly brand: unique symbol }>()(
  S.Struct({
    index: count.pipe(
      S.annotateKey({ description: "Its position among the rule's matches, the handle it is shot by" })
    ),
    attributes: S.Record(S.String, S.String).pipe(S.annotateKey({ description: "Its attributes, by name" })),
    fiber: S.String.pipe(
      S.annotateKey({ description: "The name of the nearest React component above it; empty when it had none" }),
      S.OptionFromNullOr
    ),
    focusable: S.Boolean.pipe(S.annotateKey({ description: "Whether it can take the keyboard focus" })),
    shown: S.Boolean.pipe(
      S.annotateKey({ description: "Whether it has a box on screen and sits outside every dialog the target denies" })
    )
  }).pipe($I.annotate("FoundElement", { description: "An element a component rule found on a page" }))
) {}
export declare namespace FoundElement {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link FoundElement} for the schema that checks input fields such as `index` and `attributes`
   * @category models
   */
  export interface Encoded {
    readonly index: number
    readonly attributes: { readonly [name: string]: string }
    readonly fiber: string | null
    readonly focusable: boolean
    readonly shown: boolean
  }
}

/**
 * One component, in one variant and one state, on one route
 *
 * @see {@link ComponentEntry.Encoded} for fields such as `component` and `rule`
 * @category models
 */
export class ComponentEntry extends S.Opaque<ComponentEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    component: text.pipe(S.annotateKey({ description: "The component's name, from the target's component rule" })),
    rule: text.pipe(S.annotateKey({ description: "The selector of the rule that found it" })),
    variant: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "The values of the rule's variant attributes; empty when the rule names none" })
    ),
    state: ComponentState.pipe(S.annotateKey({ description: "The state it was shot in" })),
    route: route.pipe(S.annotateKey({ description: "The path of the page it was found on" })),
    fiber: text.pipe(
      S.annotateKey({ description: "The readable name of the nearest React component above it" }),
      S.OptionFromOptionalKey
    ),
    styles: ComponentStyles.pipe(S.annotateKey({ description: "What the browser computed for it in this state" })),
    shot: ComponentShot.pipe(S.annotateKey({ description: "Its screenshot in this state" }))
  }).pipe($I.annotate("ComponentEntry", { description: "One component, in one variant and one state, on one route" }))
) {}
export declare namespace ComponentEntry {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link ComponentEntry} for the schema that checks input fields such as `component` and `rule`
   * @category models
   */
  export interface Encoded {
    readonly component: string
    readonly rule: string
    readonly variant: { readonly [attribute: string]: string }
    readonly state: ComponentState.Encoded
    readonly route: string
    readonly fiber?: string
    readonly styles: ComponentStyles.Encoded
    readonly shot: ComponentShot.Encoded
  }
}

/**
 * What the React fibers of the elements the rules found gave as names: trial 5's evidence
 *
 * @see {@link FiberReading.Encoded} for fields such as `elements` and `withFiber`
 * @category models
 */
export class FiberReading extends S.Opaque<FiberReading, { readonly brand: unique symbol }>()(
  S.Struct({
    elements: count.pipe(S.annotateKey({ description: "Elements the component rules found" })),
    withFiber: count.pipe(S.annotateKey({ description: "Of those, elements that carried a React fiber" })),
    readable: count.pipe(
      S.annotateKey({ description: "Of those, elements whose nearest component had a readable name" })
    ),
    names: S.Array(text).pipe(S.annotateKey({ description: "The distinct readable names, sorted" })),
    unreadable: S.Array(text).pipe(S.annotateKey({ description: "The distinct names judged minified, sorted" }))
  }).pipe(
    $I.annotate("FiberReading", {
      description: "What the React fibers of the elements the rules found gave as names: trial 5's evidence"
    })
  )
) {}
export declare namespace FiberReading {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link FiberReading} for the schema that checks input fields such as `elements` and `withFiber`
   * @category models
   */
  export interface Encoded {
    readonly elements: number
    readonly withFiber: number
    readonly readable: number
    readonly names: ReadonlyArray<string>
    readonly unreadable: ReadonlyArray<string>
  }
}

/**
 * A route map components did not shoot, and why
 *
 * @see {@link SkippedRoute.Encoded} for the `route` and `reason` fields
 * @category models
 */
export class SkippedRoute extends S.Opaque<SkippedRoute, { readonly brand: unique symbol }>()(
  S.Struct({
    route: route.pipe(S.annotateKey({ description: "The route asked for" })),
    reason: text.pipe(S.annotateKey({ description: "Why it was not shot" }))
  }).pipe($I.annotate("SkippedRoute", { description: "A route map components did not shoot, and why" }))
) {}
export declare namespace SkippedRoute {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link SkippedRoute} for the schema that checks input fields such as `route` and `reason`
   * @category models
   */
  export interface Encoded {
    readonly route: string
    readonly reason: string
  }
}

/**
 * A state of a component that could not be shot, and why
 *
 * @see {@link MissedShot.Encoded} for fields such as `component` and `variant`
 * @category models
 */
export class MissedShot extends S.Opaque<MissedShot, { readonly brand: unique symbol }>()(
  S.Struct({
    component: text.pipe(S.annotateKey({ description: "The component's name" })),
    variant: S.Record(S.String, S.String).pipe(S.annotateKey({ description: "Its variant attributes' values" })),
    state: ComponentState.pipe(S.annotateKey({ description: "The state that was not shot" })),
    route: route.pipe(S.annotateKey({ description: "The page it was on" })),
    reason: text.pipe(S.annotateKey({ description: "Why it was not shot" }))
  }).pipe($I.annotate("MissedShot", { description: "A state of a component that could not be shot, and why" }))
) {}
export declare namespace MissedShot {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link MissedShot} for the schema that checks input fields such as `component` and `variant`
   * @category models
   */
  export interface Encoded {
    readonly component: string
    readonly variant: { readonly [attribute: string]: string }
    readonly state: ComponentState.Encoded
    readonly route: string
    readonly reason: string
  }
}

/**
 * Every component, variant and state map components shot on a target app
 *
 * @see {@link ComponentsReport.Encoded} for fields such as `target` and `routes`
 * @category models
 */
export class ComponentsReport extends S.Opaque<ComponentsReport, { readonly brand: unique symbol }>()(
  S.Struct({
    target: text.pipe(S.annotateKey({ description: "Target identifier" })),
    routes: S.Array(route).pipe(S.annotateKey({ description: "The routes walked, in order" })),
    skipped: S.Array(SkippedRoute).pipe(S.annotateKey({ description: "Routes not walked, each with its reason" })),
    entries: S.Array(ComponentEntry).pipe(
      S.annotateKey({ description: "One entry per component, variant and state, in the order shot" })
    ),
    missed: S.Array(MissedShot).pipe(S.annotateKey({ description: "States that could not be shot, each with why" })),
    fibers: FiberReading.pipe(S.annotateKey({ description: "What the React fibers gave as names" }))
  }).pipe(
    $I.annotate("ComponentsReport", {
      description: "Every component, variant and state map components shot on a target app"
    })
  )
) {}
export declare namespace ComponentsReport {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link ComponentsReport} for the schema that checks input fields such as `target` and `routes`
   * @category models
   */
  export interface Encoded {
    readonly target: string
    readonly routes: ReadonlyArray<string>
    readonly skipped: ReadonlyArray<SkippedRoute.Encoded>
    readonly entries: ReadonlyArray<ComponentEntry.Encoded>
    readonly missed: ReadonlyArray<MissedShot.Encoded>
    readonly fibers: FiberReading.Encoded
  }
}

/**
 * `map components` could not walk, read or shoot the target's components
 *
 * @see {@link ComponentsError.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class ComponentsError extends S.TaggedError<ComponentsError, { readonly brand: unique symbol }>(
  $I.id("ComponentsError")
)(
  "ComponentsError",
  { message: text.pipe(S.annotateKey({ description: "What failed, without page or capture data" })) },
  { description: "`map components` could not walk, read or shoot the target's components" }
) {
  /** The diagnostic rendered by the CLI on standard error. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}
export declare namespace ComponentsError {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link ComponentsError} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ComponentsError"
    readonly message: string
  }
}
