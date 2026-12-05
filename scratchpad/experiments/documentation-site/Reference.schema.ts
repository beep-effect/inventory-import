/**
 * The documentation site's model, including the prose on each overload and on the export as a whole.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Identity from "@beep/identity/Identity"
import { LiteralKit } from "@beep/schema/LiteralKit"

const $I = Identity.make("@inventory/scratchpad")

/** The sections a block's prose is split into. */
export class Description extends S.Opaque<Description, { readonly brand: unique symbol }>()(
  S.Struct({
    short: S.String,
    whenToUse: S.OptionFromNullOr(S.String),
    details: S.OptionFromNullOr(S.String),
    gotchas: S.OptionFromNullOr(S.String)
  }).pipe($I.annotate("Description", { description: "The prose of an API's documentation block" }))
) {}
export declare namespace Description {
  export interface Encoded {
    readonly short: string
    readonly whenToUse: string | null
    readonly details: string | null
    readonly gotchas: string | null
  }
}

/** One titled example. */
export class Example extends S.Opaque<Example, { readonly brand: unique symbol }>()(
  S.Struct({ title: S.String, body: S.OptionFromNullOr(S.String), code: S.String }).pipe(
    $I.annotate("Example", { description: "One titled example of an API call" })
  )
) {}
export declare namespace Example {
  export interface Encoded {
    readonly title: string
    readonly body: string | null
    readonly code: string
  }
}

/** Where the receiver sits in an overload. */
export const OverloadForm = LiteralKit(["DataFirst", "DataLast"]).pipe(
  $I.annotate("OverloadForm", { description: "Where the receiver sits in an overload" })
)
export type OverloadForm = typeof OverloadForm.Type
export declare namespace OverloadForm {
  export type Encoded = "DataFirst" | "DataLast"
}

/** One overload's signature, prose and example. */
export class Overload extends S.Opaque<Overload, { readonly brand: unique symbol }>()(
  S.Struct({
    form: OverloadForm,
    signature: S.String,
    short: S.String,
    example: Example
  }).pipe($I.annotate("Overload", { description: "One overload's signature, prose and example" }))
) {}
export declare namespace Overload {
  export interface Encoded {
    readonly form: OverloadForm.Encoded
    readonly signature: string
    readonly short: string
    readonly example: Example.Encoded
  }
}

/** Why a link did not resolve. */
export const UnresolvedReason = LiteralKit(["NotFound", "Ambiguous"]).pipe(
  $I.annotate("UnresolvedReason", { description: "Why a documentation link did not resolve" })
)
export type UnresolvedReason = typeof UnresolvedReason.Type
export declare namespace UnresolvedReason {
  export type Encoded = "NotFound" | "Ambiguous"
}

/** Where a `@see` link went. */
export const Resolution = S.TaggedUnion({
  Resolved: { apiId: S.String, apiFqn: S.String },
  Unresolved: { reason: UnresolvedReason, candidates: S.Array(S.String) }
}).pipe($I.annotate("Resolution", { description: "Where a documentation link went" }))
export type Resolution = typeof Resolution.Type
export declare namespace Resolution {
  export type Resolved = Extract<Resolution, { readonly _tag: "Resolved" }>
  export namespace Resolved {
    export interface Encoded {
      readonly _tag: "Resolved"
      readonly apiId: string
      readonly apiFqn: string
    }
  }
  export type Unresolved = Extract<Resolution, { readonly _tag: "Unresolved" }>
  export namespace Unresolved {
    export interface Encoded {
      readonly _tag: "Unresolved"
      readonly reason: UnresolvedReason.Encoded
      readonly candidates: ReadonlyArray<string>
    }
  }
  export type Encoded = Resolved.Encoded | Unresolved.Encoded
}

/** One `@see` tag with its links. */
export class SeeTag extends S.Opaque<SeeTag, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String,
    links: S.Array(S.Struct({ target: S.String, text: S.OptionFromNullOr(S.String), resolution: Resolution }))
  }).pipe($I.annotate("SeeTag", { description: "One documentation see tag with its links" }))
) {}
export declare namespace SeeTag {
  export interface Encoded {
    readonly text: string
    readonly links: ReadonlyArray<{
      readonly target: string
      readonly text: string | null
      readonly resolution: Resolution.Encoded
    }>
  }
}

/** The stability label provided by the API's documentation. */
export const Stability = LiteralKit(["Stable", "Experimental", "Unstable"]).pipe(
  $I.annotate("Stability", { description: "The API's documented stability" })
)
export type Stability = typeof Stability.Type
export declare namespace Stability {
  export type Encoded = "Stable" | "Experimental" | "Unstable"
}

/** One public API. */
export class Api extends S.Opaque<Api, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String,
    kind: S.String,
    moduleName: S.String,
    apiName: S.String,
    signature: S.OptionFromNullOr(S.String),
    source: S.Struct({ file: S.String, range: S.Tuple([S.Finite, S.Finite]) }),
    description: Description,
    examples: S.Array(Example),
    overloads: S.Array(Overload),
    tags: S.Struct({
      category: S.OptionFromNullOr(S.String),
      since: S.OptionFromNullOr(S.String),
      stability: Stability,
      deprecated: S.OptionFromNullOr(S.String),
      default: S.OptionFromNullOr(S.String)
    }),
    see: S.Array(SeeTag)
  }).pipe($I.annotate("Api", { description: "One public API and its documentation" }))
) {}
export declare namespace Api {
  export interface Encoded {
    readonly id: string
    readonly kind: string
    readonly moduleName: string
    readonly apiName: string
    readonly signature: string | null
    readonly source: { readonly file: string; readonly range: readonly [number, number] }
    readonly description: Description.Encoded
    readonly examples: ReadonlyArray<Example.Encoded>
    readonly overloads: ReadonlyArray<Overload.Encoded>
    readonly tags: {
      readonly category: string | null
      readonly since: string | null
      readonly stability: Stability.Encoded
      readonly deprecated: string | null
      readonly default: string | null
    }
    readonly see: ReadonlyArray<SeeTag.Encoded>
  }
}

/** One module and its APIs. */
export class Module extends S.Opaque<Module, { readonly brand: unique symbol }>()(
  S.Struct({ moduleName: S.String, short: S.String, apis: S.Array(Api) }).pipe(
    $I.annotate("Module", { description: "One module and its APIs" })
  )
) {}
export declare namespace Module {
  export interface Encoded {
    readonly moduleName: string
    readonly short: string
    readonly apis: ReadonlyArray<Api.Encoded>
  }
}

/** One package's model. */
export class Reference extends S.Opaque<Reference, { readonly brand: unique symbol }>()(
  S.Struct({ package: S.String, commit: S.String, modules: S.Array(Module) }).pipe(
    $I.annotate("Reference", { description: "The reference for one package" })
  )
) {}
export declare namespace Reference {
  export interface Encoded {
    readonly package: string
    readonly commit: string
    readonly modules: ReadonlyArray<Module.Encoded>
  }
}

/** The package shown in the sidebar and the API shown on the page. */
export class PageProps extends S.Opaque<PageProps, { readonly brand: unique symbol }>()(
  S.Struct({ reference: Reference, moduleName: S.String, apiName: S.String }).pipe(
    $I.annotate("PageProps", { description: "The package and API shown on a reference page" })
  )
) {}
export declare namespace PageProps {
  export interface Encoded {
    readonly reference: Reference.Encoded
    readonly moduleName: string
    readonly apiName: string
  }
}
