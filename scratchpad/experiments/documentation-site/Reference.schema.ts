/**
 * The reference's model: a hand-made subset of the record Effect's jsdocs checker writes for each public API
 * (`JSDocApi`), with one field of ours, `overloads`, for the short block each overload of a dual carries.
 */
import * as S from "effect/Schema"

/** The sections a block's prose is split into, in their order. */
export const Description = S.Struct({
  short: S.String,
  whenToUse: S.NullOr(S.String),
  details: S.NullOr(S.String),
  gotchas: S.NullOr(S.String)
})
export type Description = typeof Description.Type

/** One titled example. */
export const Example = S.Struct({ title: S.String, body: S.NullOr(S.String), code: S.String })
export type Example = typeof Example.Type

/** The short block of one overload of a dual: its form and one example in that form. Ours, not Effect's. */
export const Overload = S.Struct({
  form: S.Literals(["data-first", "data-last"]),
  signature: S.String,
  short: S.String,
  example: Example
})
export type Overload = typeof Overload.Type

/** Where a `@see` link went. */
export const Resolution = S.Union([
  S.TaggedStruct("Resolved", { apiId: S.String, apiFqn: S.String }),
  S.TaggedStruct("Unresolved", { reason: S.Literals(["not-found", "ambiguous"]), candidates: S.Array(S.String) })
])

/** One `@see` tag with its links. */
export const SeeTag = S.Struct({
  text: S.String,
  links: S.Array(S.Struct({ target: S.String, text: S.NullOr(S.String), resolution: Resolution }))
})

/** One public API. */
export const Api = S.Struct({
  id: S.String,
  kind: S.String,
  moduleName: S.String,
  apiName: S.String,
  signature: S.NullOr(S.String),
  source: S.Struct({ file: S.String, range: S.Tuple([S.Finite, S.Finite]) }),
  description: Description,
  examples: S.Array(Example),
  overloads: S.Array(Overload),
  tags: S.Struct({
    category: S.NullOr(S.String),
    since: S.NullOr(S.String),
    stability: S.Literals(["stable", "experimental", "unstable"]),
    deprecated: S.NullOr(S.String),
    default: S.NullOr(S.String)
  }),
  see: S.Array(SeeTag)
})
export type Api = typeof Api.Type

/** One module and its APIs. */
export const Module = S.Struct({ moduleName: S.String, short: S.String, apis: S.Array(Api) })
export type Module = typeof Module.Type

/** One package's model. */
export const Reference = S.Struct({ package: S.String, commit: S.String, modules: S.Array(Module) })
export type Reference = typeof Reference.Type

/** What one page draws: the whole package for its sidebar, and the API it is about. */
export const PageProps = S.Struct({ reference: Reference, moduleName: S.String, apiName: S.String })
export type PageProps = typeof PageProps.Type
