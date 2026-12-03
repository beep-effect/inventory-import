/**
 * The names of a package's declarations, as tokens for Effect's own constructors.
 *
 * A package has one composer, made in `src/internal/identity.ts` by one call that takes its npm name. The composer
 * mints only what Effect's constructors (and `@alchemy.run/domain`'s makers) already take: an identifier string with
 * its literal type, an annotation record, and a pipeable annotator that keeps a schema's own statics. The constructor
 * stays at the call site, so a reader, the Effect language service and the repository's laws all see Effect.
 *
 * ```ts
 * // src/internal/identity.ts
 * export const $I = Identity.make("@inventory/probe")
 *
 * // a schema class, a service, a non-class schema, a check, a block
 * class Shelf extends S.Class<Shelf, { readonly brand: unique symbol }>($I.id("Shelf"))(fields, { description }) {}
 * class Clock extends Context.Service<Clock, ClockShape>()($I.id("Clock")) {}
 * const Code = S.String.pipe(S.brand("Code"), $I.annotate("Code", { description }))
 * const even = S.makeFilter(isEven, $I.annotation("Even", { description }))
 * class Counted extends Domain.Event("Counted", fields, $I.annotation("Counted", { description })) {}
 * ```
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import { dual } from "effect/Function"
import type * as S from "effect/Schema"

/**
 * A name a package gives one declaration: not empty, and with no `/` (the `/` separates the package from the name).
 * Resolves to `never` for a refused literal, so a call with one does not compile. A plain `string` passes: the law
 * reads the literal at the call, the type can only read what it is given.
 *
 * @category models
 */
export type Name<N extends string> = N extends "" ? never : N extends `${string}/${string}` ? never : N

type Segment<S extends string> = S extends ""
  ? never
  : S extends `${string}/${string}`
    ? never
    : S extends `${string} ${string}`
      ? never
      : Lowercase<S> extends S
        ? S
        : never

/**
 * An npm package name, `@scope/name` or `name`: each part not empty, in small letters, with no space and no further
 * `/`. Resolves to `never` for a refused literal. The law compares the literal with `package.json`; this only refuses
 * what can never be one.
 *
 * @category models
 */
export type PackageName<P extends string> = P extends `@${infer Scope}/${infer Rest}`
  ? [Segment<Scope>] extends [never]
    ? never
    : [Segment<Rest>] extends [never]
      ? never
      : P
  : P extends `@${string}`
    ? never
    : [Segment<P>] extends [never]
      ? never
      : P

/**
 * What every annotation the composer makes carries beside its name: a `description`, which no declaration goes
 * without, and no `identifier` of the caller's, since the composer writes that one.
 *
 * @category models
 */
export interface Described {
  readonly description: string
  readonly identifier?: never
}

/**
 * An annotation record: the caller's keys, then the identifier.
 *
 * @category models
 */
export type Annotation<Id extends string, Extras extends Described> = Omit<Extras, "identifier"> & {
  readonly identifier: Id
}

/**
 * A schema after `annotate`: what Effect's `annotate` rebuilds, with the schema's own statics (a `LiteralKit`'s
 * `literals` and `is`, a tagged union's `cases` and `match`) kept.
 *
 * @category models
 */
export type Annotated<Schema extends S.Top> = Schema["Rebuild"] & Omit<Schema, keyof Schema["Rebuild"] | keyof S.Top>

/**
 * The annotation a schema takes from `annotate`: Effect's own `Annotations.Bottom` for that schema, with a
 * `description` and no `identifier`.
 *
 * @category models
 */
export type SchemaExtras<Schema extends S.Top> = S.Annotations.Bottom<Schema["Type"], Schema["~type.parameters"]> &
  Described

/**
 * One package's composer: the three tokens its declarations take their names from. `Composer` with no argument is the
 * type a factory receives when it is handed "the ability to name things".
 *
 * @category models
 */
export interface Composer<P extends string = string> {
  /**
   * The identifier `<package>/<name>`, with its literal type kept: the first argument of `S.Class`, `S.TaggedError`,
   * `S.TaggedClass`, `S.Error`, `Base.extend`, `Context.Service`, `Context.Reference` and `HttpApiMiddleware.Service`.
   */
  readonly id: <const N extends string>(name: N & Name<N>) => `${P}/${N}`
  /**
   * An annotation record `{ ...extras, identifier }`: for a schema's `.annotate`, a check (`S.makeFilter`,
   * `S.isPattern`) and the last argument of a `@alchemy.run/domain` block. Data-first with the name first; the
   * data-last form `annotation(extras)(name)` exists for the dual law and is not the one to write.
   */
  readonly annotation: {
    <const Extras extends Described>(
      extras: Extras
    ): <const N extends string>(name: N & Name<N>) => Annotation<`${P}/${N}`, Extras>
    <const N extends string, const Extras extends Described>(
      name: N & Name<N>,
      extras: Extras
    ): Annotation<`${P}/${N}`, Extras>
  }
  /**
   * The same record applied to a non-class schema, keeping its own statics. Pipeable (`schema.pipe($I.annotate("X",
   * { description }))`) and data-first (`$I.annotate(schema, "X", { description })`).
   */
  readonly annotate: {
    <Schema extends S.Top, const N extends string>(
      name: N & Name<N>,
      extras: SchemaExtras<Schema>
    ): (self: Schema) => Annotated<Schema>
    <Schema extends S.Top, const N extends string>(
      self: Schema,
      name: N & Name<N>,
      extras: SchemaExtras<Schema>
    ): Annotated<Schema>
  }
}

// What Effect's own schema owns: a rebuilt schema keeps its own, and only the rest is copied over.
const protocol: ReadonlyArray<PropertyKey> = [
  "~effect/Schema/Schema",
  "annotate",
  "annotateKey",
  "ast",
  "check",
  "make",
  "makeEffect",
  "makeOption",
  "pipe",
  "rebuild"
]

const keepStatics = <Schema extends S.Top>(source: Schema, rebuilt: Schema["Rebuild"]): Annotated<Schema> => {
  for (const key of Reflect.ownKeys(source)) {
    if (A.contains(protocol, key) || Reflect.getOwnPropertyDescriptor(rebuilt, key) !== undefined) continue
    const descriptor = Reflect.getOwnPropertyDescriptor(source, key)
    // `rebuilt` is the fresh, extensible object `annotate` just made, and the key is absent from it, so the define
    // cannot be refused; were it refused, the static would be missing and the statics test would say so.
    if (descriptor !== undefined) Reflect.defineProperty(rebuilt, key, descriptor)
  }
  // An assertion: the copy above is what makes the statics present, and the type-checker cannot follow a copy of
  // property descriptors. `Annotated` names exactly the keys the loop copies.
  return rebuilt as Annotated<Schema>
}

/**
 * The composer of the package `packageName`, the one call of `src/internal/identity.ts`. The argument is the
 * `package.json` name, written as a literal (a law compares the two).
 *
 * @category constructors
 */
export const make = <const P extends string>(packageName: P & PackageName<P>): Composer<P> => {
  const id: Composer<P>["id"] = (name) => `${packageName}/${name}`

  const annotation: Composer<P>["annotation"] = dual(
    2,
    <const N extends string, const Extras extends Described>(
      name: N & Name<N>,
      extras: Extras
    ): Annotation<`${P}/${N}`, Extras> => ({ ...extras, identifier: `${packageName}/${name}` })
  )

  const annotate: Composer<P>["annotate"] = dual(
    3,
    <Schema extends S.Top, const N extends string>(
      self: Schema,
      name: N & Name<N>,
      extras: SchemaExtras<Schema>
    ): Annotated<Schema> => keepStatics(self, self.annotate({ ...extras, identifier: `${packageName}/${name}` }))
  )

  return { id, annotation, annotate }
}
