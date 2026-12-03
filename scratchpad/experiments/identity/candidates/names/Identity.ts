/**
 * Identity, name first. A package has one composer, made by one call from its npm name. Calling the composer with a
 * name gives a `Name`: one value written once, from which everything a declaration needs is read without wrapping
 * any of Effect's constructors.
 *
 * - `name.id` is the identifier string, `<package>/<Name>`, with its literal type: the first argument of `S.Class`,
 *   `S.TaggedError`, `Context.Service`, `Context.Reference` and `HttpApiMiddleware.Service`.
 * - `name.annotations({ description })` is an annotation record carrying the identifier and the title: the last
 *   argument of a check (`S.makeFilter`, `S.isPattern`), a class or an `@alchemy.run/domain` block.
 * - `name.annotate({ description })` annotates a non-class schema in a pipe and keeps its own statics (a
 *   `LiteralKit`'s, a tagged union's).
 *
 * Every member takes one value, so none needs a `dual` form.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import { dual } from "effect/Function"
import type * as S from "effect/Schema"

// ---------------------------------------------------------------------------------------------------------------------
// What a package name and a name may be, checked by the type-checker.
// ---------------------------------------------------------------------------------------------------------------------

/** Characters npm refuses anywhere in a package name. */
type NpmForbidden = " " | "~" | "'" | "!" | "(" | ")" | "*" | "\\" | ":" | "?" | "#" | "%" | "&" | "\"" | "<" | ">"

/** A part of a package name (the scope, or the name after it): not empty, not led by a dot or an underscore. */
type NpmPart<Part extends string> = Part extends "" | `.${string}` | `_${string}` | `${string}/${string}`
  ? false
  : Part extends `${string}${NpmForbidden}${string}`
    ? false
    : true

/** Whether `P` is an npm package name: `@scope/name` or `name`, in small letters. */
type IsPackageName<P extends string> = P extends Lowercase<P>
  ? P extends `@${infer Scope}/${infer Rest}`
    ? NpmPart<Scope> extends true
      ? NpmPart<Rest>
      : false
    : NpmPart<P>
  : false

/**
 * Nothing when `P` is an npm package name written as a literal, and otherwise one more argument `make` cannot be
 * given, labelled with the reason (rest arguments for the reason `NameRefusal` gives).
 *
 * @category models
 */
export type PackageRefusal<P extends string> = string extends P
  ? [refused: "the package name is written as a literal"]
  : IsPackageName<P> extends true
    ? []
    : [refused: "the package name is not an npm name"]

/**
 * Nothing when `N` is a name a composer accepts (a literal, not empty, with no `/`, since nothing comes between the
 * package and the name, and no space), and otherwise one more argument the call cannot give, labelled with the
 * reason. Written as rest arguments, not as `N & Check<N>`: an intersection in the parameter makes a composer
 * unassignable to its own `Namer` type (TypeScript relates the generic signature to itself as
 * `N & Check<N & Check<N>>`), which a factory taking a `Namer` needs.
 *
 * @category models
 */
export type NameRefusal<N extends string> = string extends N
  ? [refused: "a name is written as a literal"]
  : N extends ""
    ? [refused: "a name is not empty"]
    : N extends `${string}/${string}`
      ? [refused: "nothing comes between the package and the name: no slash"]
      : N extends `${string} ${string}`
        ? [refused: "a name has no space"]
        : []

// ---------------------------------------------------------------------------------------------------------------------
// The annotation record and its extras.
// ---------------------------------------------------------------------------------------------------------------------

/**
 * What a caller adds to a name's annotation: a `description` always (all 1,458 of today's calls pass one), any other
 * key of Effect's or the library's records, and never an `identifier`, which is the name's.
 *
 * @category models
 */
export interface Extras {
  readonly description: string
  readonly identifier?: never
  readonly [key: string]: unknown
}

/**
 * The record a name's `annotations` returns: the caller's extras, the identifier, and the name as the title unless
 * the extras give one.
 *
 * @category models
 */
export type Annotation<Id extends string, N extends string, E extends Extras> = Omit<E, "identifier"> & {
  readonly identifier: Id
  readonly title: E extends { readonly title: infer T extends string } ? T : N
}

/**
 * What `annotate` accepts for a schema: Effect's own record for that schema, with a `description` and no
 * `identifier`.
 *
 * @category models
 */
export type SchemaExtras<Sch extends S.Top> = S.Annotations.Bottom<Sch["Type"], Sch["~type.parameters"]> & {
  readonly description: string
  readonly identifier?: never
}

/**
 * A schema annotated by `annotate`: Effect's rebuilt schema, with the statics of the schema it was made from (a
 * `LiteralKit`'s `Enum` and `is`, a tagged union's `cases` and `match`).
 *
 * @category models
 */
export type Preserved<Sch extends S.Top> = Sch["Rebuild"] & Omit<Sch, keyof Sch["Rebuild"] | keyof S.Top>

// ---------------------------------------------------------------------------------------------------------------------
// A name, a namer, a composer.
// ---------------------------------------------------------------------------------------------------------------------

/**
 * One name of a package: the value a declaration reads its identifier, its annotation and its annotator from.
 *
 * @category models
 */
export interface Name<P extends string = string, N extends string = string> {
  /** `<package>/<Name>`, with its literal type kept. */
  readonly id: `${P}/${N}`
  /** The name alone, as it was written. */
  readonly name: N
  /** The annotation record: the extras, the identifier and the title. */
  readonly annotations: <const E extends Extras>(extras: E) => Annotation<`${P}/${N}`, N, E>
  /** Annotates a non-class schema in a pipe, keeping its own statics. */
  readonly annotate: <Sch extends S.Top>(extras: SchemaExtras<Sch>) => (self: Sch) => Preserved<Sch>
}

/**
 * The ability to name things in one package: what a factory receives when the caller lets it choose names. A
 * composer is one.
 *
 * @category models
 */
export interface Namer<P extends string = string> {
  <const N extends string>(name: N, ...refused: NameRefusal<N>): Name<P, N>
}

/**
 * A package's one composer: a namer that also says which package it names for.
 *
 * @category models
 */
export interface Composer<P extends string = string> extends Namer<P> {
  /** The package's npm name, as `make` was given it. */
  readonly package: P
}

// ---------------------------------------------------------------------------------------------------------------------
// Keeping a schema's statics through Effect's rebuild.
// ---------------------------------------------------------------------------------------------------------------------

/** Members every schema has: the rebuilt schema's own are kept, never the source's. */
const protocolKeys: ReadonlyArray<PropertyKey> = [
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

/**
 * Copies the source's own statics onto the rebuilt schema, leaving the rebuilt schema's members as they are. A
 * descriptor the rebuilt schema refuses is left out: nothing here throws, and the type-check of the schema's users
 * then says which static is missing.
 */
const preserve: {
  <Sch extends S.Top>(source: Sch, annotated: Sch["Rebuild"]): Preserved<Sch>
  <Sch extends S.Top>(annotated: Sch["Rebuild"]): (source: Sch) => Preserved<Sch>
} = dual(2, <Sch extends S.Top>(source: Sch, annotated: Sch["Rebuild"]): Preserved<Sch> => {
  A.forEach(Reflect.ownKeys(source), (key) => {
    const descriptor = Reflect.getOwnPropertyDescriptor(source, key)
    if (
      descriptor !== undefined &&
      !A.contains(protocolKeys, key) &&
      Reflect.getOwnPropertyDescriptor(annotated, key) === undefined
    ) {
      Reflect.defineProperty(annotated, key, descriptor)
    }
  })
  // Unavoidable: the statics were copied by `Reflect`, which the type-checker does not follow.
  return annotated as Preserved<Sch>
})

// ---------------------------------------------------------------------------------------------------------------------
// The constructors.
// ---------------------------------------------------------------------------------------------------------------------

/** The name `name` of package `pkg`. Curried, so each function takes one value. */
const nameIn =
  <const P extends string>(pkg: P) =>
  <const N extends string>(name: N, ..._refused: NameRefusal<N>): Name<P, N> => {
    const id: `${P}/${N}` = `${pkg}/${name}`
    const annotations = <const E extends Extras>(extras: E): Annotation<`${P}/${N}`, N, E> => {
      const { identifier: _dropped, ...rest } = extras
      // Unavoidable: TypeScript types the spread of a generic record as `Omit<E, "identifier"> & ...` only through
      // this assertion; the run-time value is exactly that record.
      return { title: name, ...rest, identifier: id } as Annotation<`${P}/${N}`, N, E>
    }
    const annotate =
      <Sch extends S.Top>(extras: SchemaExtras<Sch>) =>
      (self: Sch): Preserved<Sch> =>
        preserve(self, self.annotate({ title: name, ...extras, identifier: id }))
    return { id, name, annotations, annotate }
  }

/**
 * The composer of one package, from its npm name written as a literal. A package's `src/internal/identity.ts` is
 * this one call, and a law compares its argument with `package.json`.
 *
 * @category constructors
 */
export const make = <const P extends string>(packageName: P, ..._refused: PackageRefusal<P>): Composer<P> =>
  Object.assign(nameIn(packageName), { package: packageName })
