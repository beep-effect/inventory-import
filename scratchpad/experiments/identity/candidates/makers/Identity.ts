/**
 * Identity, the makers candidate: a package names what it declares as `<npm name>/<Name>`, and its one composer
 * offers makers that take the name once and call Effect's own constructors with it.
 *
 * - `make("@inventory/probe")` is the package's composer, written once in `src/internal/identity.ts`.
 * - `id`, `annotate`, `annotation`: the two outputs every caller needs, a string and an annotation.
 * - `Class`, `TaggedError`, `Opaque`, `Service`, `Reference`, `Middleware`: Effect's constructors with the name
 *   written once, each returning exactly what Effect's own call returns.
 *
 * @packageDocumentation
 */
import type * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import type * as HttpApiSecurity from "effect/http-api/HttpApiSecurity"
import type * as Types from "effect/Types"

// ---------------------------------------------------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------------------------------------------------

/**
 * `unknown` when `N` is a name a composer accepts: not empty, with no `/` and no space. Otherwise `never`, so a
 * parameter typed `N & NameCheck<N>` refuses the call. A widened `string` passes, so a factory can forward a name it
 * was given; that every declaration's name is a literal is the law's to check, not the type's.
 *
 * @category names
 */
export type NameCheck<N extends string> = N extends ""
  ? never
  : N extends `${string}/${string}` | `${string} ${string}`
    ? never
    : unknown

type NpmPart<P extends string> = P extends "" | `${string}/${string}` | `${string} ${string}` ? never : unknown

/**
 * `unknown` when `P` is an npm package name (`name` or `@scope/name`, small letters), otherwise `never`.
 *
 * @category names
 */
export type PackageCheck<P extends string> = string extends P
  ? never
  : P extends Lowercase<P>
    ? P extends `@${infer Scope}/${infer Rest}`
      ? NpmPart<Scope> & NpmPart<Rest>
      : P extends `@${string}`
        ? never
        : NpmPart<P>
    : never

/**
 * The identifier a composer of package `P` gives the name `N`.
 *
 * @category names
 */
export type Identifier<P extends string, N extends string> = `${P}/${N}`

// ---------------------------------------------------------------------------------------------------------------------
// Annotations
// ---------------------------------------------------------------------------------------------------------------------

/**
 * What every annotation a composer writes must carry: what the thing is, for the people who read it.
 *
 * @category annotations
 */
export interface Described {
  readonly description: string
}

/**
 * The record `annotation` returns: the caller's keys, then the identifier and the short title the composer owns.
 *
 * @category annotations
 */
export type Annotation<P extends string, N extends string, A> = Omit<A, "identifier"> & {
  readonly identifier: Identifier<P, N>
  readonly title: string
}

/**
 * A schema rebuilt by `.annotate`, with the statics of the schema it came from (a `LiteralKit`'s, a tagged union's).
 *
 * @category annotations
 */
export type Preserved<Sch extends S.Top> = Sch["Rebuild"] & Omit<Sch, keyof Sch["Rebuild"] | keyof S.Top>

// Effect's own protocol members: the rebuilt schema keeps its own, every other own key is copied over.
const PROTOCOL_KEYS: ReadonlyArray<PropertyKey> = [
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

const copyStatics = <Sch extends S.Top>(source: Sch, annotated: Sch["Rebuild"]): Preserved<Sch> => {
  for (const key of Reflect.ownKeys(source)) {
    if (PROTOCOL_KEYS.includes(key) || Reflect.getOwnPropertyDescriptor(annotated, key) !== undefined) continue
    const descriptor = Reflect.getOwnPropertyDescriptor(source, key)
    // A rebuilt schema is a fresh, extensible object, so defineProperty cannot answer false here; nothing is thrown
    // either way (docs/standards/no-throw.md), and a refused key would show in the statics test.
    if (descriptor !== undefined) Reflect.defineProperty(annotated, key, descriptor)
  }
  // Assertion: Reflect copies the keys `Preserved` names, and the type system cannot follow a reflective copy.
  return annotated as Preserved<Sch>
}

/** What `HttpApiMiddleware.Service` accepts as `error` (Effect does not export its alias). */
type ErrorConstraint = S.Top | ReadonlyArray<S.Top>

// ---------------------------------------------------------------------------------------------------------------------
// The makers' types, each Effect's own signature with the identifier argument replaced by a name
// ---------------------------------------------------------------------------------------------------------------------

type MissingSelf<Usage extends string> = `Missing \`Self\` generic - use \`class Self extends ${Usage}<Self>(...)\``

/**
 * Effect's annotations for a class declaration, with a required `description`. The identifier is the maker's; a
 * `title` the caller gives wins over the name.
 *
 * @category makers
 */
export type ClassAnnotations<Self, TP extends ReadonlyArray<S.Top>> = Omit<
  S.Annotations.Declaration<Self, TP>,
  "identifier"
> &
  Described

/**
 * `$I.Class<Self, Brand>("Name")`: `S.Class<Self, Brand>("<package>/Name")`, title `Name`.
 *
 * @category makers
 */
export interface ClassMaker {
  <Self = never, Brand = {}>(
    name: string
  ): {
    <const Fields extends S.Struct.Fields>(
      fields: Fields,
      annotations: ClassAnnotations<Self, readonly [S.Struct<Fields>]>
    ): [Self] extends [never] ? MissingSelf<"Schema.Class"> : S.Class<Self, S.Struct<Fields>, Brand>
    <Sch extends S.Struct<S.Struct.Fields>>(
      schema: Sch,
      annotations: ClassAnnotations<Self, readonly [Sch]>
    ): [Self] extends [never] ? MissingSelf<"Schema.Class"> : S.Class<Self, Sch, Brand>
  }
}

/**
 * `$I.TaggedError<Self, Brand>()("Name", fields, { description })`: `S.TaggedError<Self, Brand>("<package>/Name")`
 * with the tag `Name` and the title `Name`.
 *
 * @category makers
 */
export interface TaggedErrorMaker {
  <Self = never, Brand = {}>(): {
    <const Tag extends string, const Fields extends S.Struct.Fields>(
      tag: Tag & NameCheck<Tag>,
      fields: Fields,
      annotations: ClassAnnotations<Self, readonly [S.TaggedStruct<Tag, Fields>]>
    ): [Self] extends [never]
      ? MissingSelf<"Schema.TaggedError">
      : S.Class<Self, S.TaggedStruct<Tag, Fields>, Cause.YieldableError & Brand>
  }
}

/**
 * `$I.Opaque<Self, Brand>("Name")(struct, { description })`: `S.Opaque<Self, Brand>()` over the struct annotated
 * with the identifier, the title and the description.
 *
 * @category makers
 */
export interface OpaqueMaker {
  <Self, Brand = {}>(
    name: string
  ): <Sch extends S.Top>(
    schema: Sch,
    annotations: Omit<S.Annotations.Bottom<Sch["Type"], Sch["~type.parameters"]>, "identifier"> & Described
  ) => S.Opaque<Self, Sch["Rebuild"], Brand> & Omit<Sch["Rebuild"], keyof S.Top>
}

/**
 * `$I.Service<Self, Shape>()("Name", options?)`: `Context.Service<Self, Shape>()("<package>/Name", options)`, the key
 * kept as a literal type.
 *
 * @category makers
 */
export interface ServiceMaker<P extends string> {
  <Self, Shape>(): <
    const Name extends string,
    E = never,
    R = Types.unassigned,
    Args extends ReadonlyArray<unknown> = never
  >(
    name: Name & NameCheck<Name>,
    options?:
      | {
          readonly make?: ((...args: Args) => Effect.Effect<Shape, E, R>) | Effect.Effect<Shape, E, R> | undefined
        }
      | undefined
  ) => Context.ServiceClass<Self, Identifier<P, Name>, Shape> &
    ([Types.unassigned] extends [R]
      ? unknown
      : {
          readonly make: [Args] extends [never] ? Effect.Effect<Shape, E, R> : (...args: Args) => Effect.Effect<Shape, E, R>
        })
}

/**
 * `$I.Middleware<Self, Config>()("Name", options?)`: `HttpApiMiddleware.Service<Self, Config>()("<package>/Name")`.
 *
 * @category makers
 */
export interface MiddlewareMaker<P extends string> {
  <
    Self,
    Config extends { requires?: unknown; provides?: unknown; clientError?: unknown } = {
      requires: never
      provides: never
      clientError: never
    }
  >(): <
    const Name extends string,
    const Error extends ErrorConstraint = never,
    const Security extends Record<string, HttpApiSecurity.HttpApiSecurity> = never,
    RequiredForClient extends boolean = false
  >(
    name: Name & NameCheck<Name>,
    options?:
      | {
          readonly error?: Error | undefined
          readonly security?: Security | undefined
          readonly requiredForClient?: RequiredForClient | undefined
        }
      | undefined
  ) => HttpApiMiddleware.ServiceClass<
    Self,
    Identifier<P, Name>,
    {
      requires: "requires" extends keyof Config ? Config["requires"] : never
      provides: "provides" extends keyof Config ? Config["provides"] : never
      error: Error
      clientError: "clientError" extends keyof Config ? Config["clientError"] : never
      requiredForClient: RequiredForClient
      security: Security
    }
  >
}

// ---------------------------------------------------------------------------------------------------------------------
// The composer
// ---------------------------------------------------------------------------------------------------------------------

/**
 * `$I.annotate("Name", { description })` pipes; `$I.annotate(schema, "Name", { description })` applies it at once,
 * the form a recursive class needs where the pipe form trips TS2310.
 *
 * @category annotations
 */
export interface Annotate {
  <const N extends string, Sch extends S.Top>(
    name: N & NameCheck<N>,
    annotations: Omit<S.Annotations.Bottom<Sch["Type"], Sch["~type.parameters"]>, "identifier"> & Described
  ): (self: Sch) => Preserved<Sch>
  <Sch extends S.Top, const N extends string>(
    self: Sch,
    name: N & NameCheck<N>,
    annotations: Omit<S.Annotations.Bottom<Sch["Type"], Sch["~type.parameters"]>, "identifier"> & Described
  ): Preserved<Sch>
}

/**
 * `$I.Reference<Service>()("Name", { defaultValue })`: `Context.Reference<Service>("<package>/Name", ...)`. Curried
 * like `Service`, so the name is inferred and checked while the service type is given.
 *
 * @category makers
 */
export interface ReferenceMaker {
  <Service>(): <const N extends string>(
    name: N & NameCheck<N>,
    options: { readonly defaultValue: () => Service }
  ) => Context.Reference<Service>
}

/**
 * One package's composer: everything it declares is named `<package>/<Name>` through it.
 *
 * @category models
 */
export interface Composer<P extends string> {
  /** The npm name, as `package.json` gives it. */
  readonly package: P
  /** The identifier string, for a constructor no maker wraps (`Base.extend<X>($I.id("X"))`, `S.Error`, a test). */
  readonly id: <const N extends string>(name: N & NameCheck<N>) => Identifier<P, N>
  /** The annotation record, for a check (`S.makeFilter`, `S.isPattern`) or a domain block's last argument. */
  readonly annotation: <const N extends string, const A extends Described>(
    name: N & NameCheck<N>,
    annotations: A
  ) => Annotation<P, N, A>
  /** A non-class schema's annotator, keeping its statics. */
  readonly annotate: Annotate
  readonly Class: ClassMaker
  readonly TaggedError: TaggedErrorMaker
  readonly Opaque: OpaqueMaker
  readonly Service: ServiceMaker<P>
  readonly Reference: ReferenceMaker
  readonly Middleware: MiddlewareMaker<P>
}

/**
 * The smallest thing a factory needs to name what it builds: the identifier and the two annotation forms. A factory
 * takes `Namer` (any package's composer is one) instead of the whole composer.
 *
 * @category models
 */
export type Namer = Pick<Composer<string>, "id" | "annotate" | "annotation">

/**
 * The composer of the package named `pkg`. The argument is the `name` of the package's `package.json`, written as a
 * literal: a law compares the two.
 *
 * @category constructors
 */
export const make = <const P extends string>(pkg: P & PackageCheck<P>): Composer<P> => {
  const root: P = pkg
  // Called with an explicit type argument everywhere, so a checked name (`N & NameCheck<N>`) is read as `N`.
  const key = <N extends string>(name: N): Identifier<P, N> => `${root}/${name}`

  const id: Composer<P>["id"] = <const N extends string>(name: N & NameCheck<N>) => key<N>(name)

  const annotation: Composer<P>["annotation"] = <const N extends string, const A extends Described>(
    name: N & NameCheck<N>,
    annotations: A
  ) => ({ title: name, ...annotations, identifier: key<N>(name) })

  const annotate: Annotate = dual(
    (args) => S.isSchema(args[0]),
    <Sch extends S.Top>(self: Sch, name: string, annotations: Described): Preserved<Sch> =>
      copyStatics(self, self.annotate({ title: name, ...annotations, identifier: key(name) }))
  )

  // Assertion: Effect's `S.Class` is overloaded (fields or a struct), and an implementation cannot be checked against
  // overloads. The body hands each case to the matching overload of Effect's own call; the test compares the types.
  const Class = (<Self, Brand>(name: string) =>
    (schema: S.Struct.Fields | S.Struct<S.Struct.Fields>, annotations: Described) => {
      const build = S.Class<Self, Brand>(key(name))
      const record = { title: name, ...annotations, identifier: key(name) }
      return S.isSchema(schema) ? build(schema, record) : build(schema, record)
    }) as ClassMaker

  const TaggedError: TaggedErrorMaker =
    <Self, Brand>() =>
    <const Tag extends string, const Fields extends S.Struct.Fields>(
      tag: Tag & NameCheck<Tag>,
      fields: Fields,
      annotations: ClassAnnotations<Self, readonly [S.TaggedStruct<Tag, Fields>]>
    ) =>
      S.TaggedError<Self, Brand>(key<Tag>(tag))<Tag, Fields>(tag, fields, {
        title: tag,
        ...annotations,
        identifier: key<Tag>(tag)
      })

  // Assertion, here and on `Service` and `Middleware`: TypeScript cannot compare two curried generic functions whose
  // inner signature mentions the outer type parameters ("two different types with this name exist"); the
  // implementation is written with the interface's own type parameters, so the two are the same type.
  const Opaque = (<Self, Brand>(name: string) =>
    <Sch extends S.Top>(
      schema: Sch,
      annotations: Omit<S.Annotations.Bottom<Sch["Type"], Sch["~type.parameters"]>, "identifier"> & Described
    ): S.Opaque<Self, Sch["Rebuild"], Brand> & Omit<Sch["Rebuild"], keyof S.Top> =>
      S.Opaque<Self, Brand>()(schema.annotate({ title: name, ...annotations, identifier: key(name) }))) as OpaqueMaker

  const Service = (<Self, Shape>() =>
    <const Name extends string, E = never, R = Types.unassigned, Args extends ReadonlyArray<unknown> = never>(
      name: Name & NameCheck<Name>,
      options?:
        | { readonly make?: ((...args: Args) => Effect.Effect<Shape, E, R>) | Effect.Effect<Shape, E, R> | undefined }
        | undefined
    ) =>
      Context.Service<Self, Shape>()(key<Name>(name), options)) as ServiceMaker<P>

  const Reference: ReferenceMaker =
    <Service>() =>
    <const N extends string>(name: N & NameCheck<N>, options: { readonly defaultValue: () => Service }) =>
      Context.Reference<Service>(key<N>(name), options)

  const Middleware = (<Self, Config extends { requires?: unknown; provides?: unknown; clientError?: unknown }>() =>
    <
      const Name extends string,
      const Error extends ErrorConstraint = never,
      const Security extends Record<string, HttpApiSecurity.HttpApiSecurity> = never,
      RequiredForClient extends boolean = false
    >(
      name: Name & NameCheck<Name>,
      options?:
        | {
            readonly error?: Error | undefined
            readonly security?: Security | undefined
            readonly requiredForClient?: RequiredForClient | undefined
          }
        | undefined
    ) =>
      HttpApiMiddleware.Service<Self, Config>()(key<Name>(name), options)) as MiddlewareMaker<P>

  return { package: root, id, annotation, annotate, Class, TaggedError, Opaque, Service, Reference, Middleware }
}
