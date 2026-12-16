/**
 * The names a package gives its declarations.
 *
 * **Details**
 *
 * A package has one composer, made in its `identity.ts`, among its source's internals, by one call that takes its
 * `package.json` name. An identifier is that name, a `/` and the declaration's own name: `@inventory/kernel/Role`.
 * The composer has four verbs, one for each thing Effect's constructors (and `@alchemy.run/domain`'s makers) take,
 * and the constructor stays at the call site, so a reader, the Effect language service and the repository's laws all
 * see Effect.
 *
 * A check (`S.makeFilter`, `S.isPattern`) takes a plain `{ description }` and no name: Effect gives a check's
 * identifier to every schema that ends with it, so the schema is what is named.
 *
 * What it leaves to the identity law, which reads the literal at each call: that a name ends with the name of the
 * class, const or block it names, that a name is given once in a package, that the package name equals
 * `package.json`, that `annotate` is the last naming step of its pipe, and that an `S.Class` or `S.TaggedError`
 * record has a description.
 *
 * **Example** (The same package name on a declaration and its schema)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import * as Identity from "@beep/identity/Identity"
 *
 * const $I = Identity.make("@example/library")
 * const Title = S.String.pipe($I.annotate("Title", { description: "The title printed on a book" }))
 * S.resolveAnnotations(Title)?.identifier === $I.id("Title")
 * // => true
 * ```
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import type * as S from "effect/Schema"

import { unsafeAssert } from "@beep/unsafe-assert"

// The characters of a text, one member each: a set of characters is written once, as the text, never as a union.
type Chars<Text extends string> = Text extends `${infer First}${infer Rest}` ? First | Chars<Rest> : never

type Upper = Chars<"ABCDEFGHIJKLMNOPQRSTUVWXYZ">
type Lower = Lowercase<Upper>
type Digit = Chars<"0123456789">

type AllOf<Text extends string, Allowed extends string> = Text extends ""
  ? true
  : Text extends `${infer First}${infer Rest}`
    ? First extends Allowed
      ? AllOf<Rest, Allowed>
      : false
    : false

// `true` when `T` is a union of two members or more.
type IsUnion<T, U = T> = T extends unknown ? ([U] extends [T] ? false : true) : never

// `true` when `T` is `string` or a template with a hole (`${string}Id`): a record keyed by it has an index signature,
// so the empty record fits it, which no record keyed by a written literal allows.
type IsPattern<T extends string> = {} extends Record<T, 1> ? true : false

// `true` past `Max` characters: one character a step, stopping at the one after the `Max`th, so a very long text is
// refused for its length before the walk over its characters could reach the compiler's depth limit.
type LongerThan<
  Text extends string,
  Max extends number,
  Count extends ReadonlyArray<unknown> = readonly []
> = Text extends `${string}${infer Rest}`
  ? Count["length"] extends Max
    ? true
    : LongerThan<Rest, Max, readonly [...Count, unknown]>
  : false

type NpmPart<Text extends string> = Text extends ""
  ? false
  : Text extends `.${string}` | `_${string}`
    ? false
    : AllOf<Text, Lower | Digit | "-" | "." | "_">

/**
 * Why a package name is refused, as the text the compiler prints, or `never` when it is an npm name: `@scope/name`
 * or `name`, one literal of at most 214 characters, in small letters, digits and `- . _`. The identity law compares
 * the literal with `package.json`; the type only refuses what could never be one.
 *
 * @category models
 */
export type PackageNameProblem<P extends string> = [IsPattern<P>] extends [true]
  ? "identity: the package name is written whole as a literal"
  : true extends IsUnion<P>
    ? "identity: the package name is one literal, not a union of several"
    : LongerThan<P, 214> extends true
      ? "identity: npm allows at most 214 characters in a package name"
      : P extends `@${infer Scope}/${infer Rest}`
        ? NpmPart<Scope> extends true
          ? NpmPart<Rest> extends true
            ? never
            : "identity: the part after the scope is not an npm name (small letters, digits, - . _, no further /)"
          : "identity: the scope is not an npm name"
        : NpmPart<P> extends true
          ? never
          : "identity: not an npm package name (small letters, digits, - . _; a scope is @scope/name)"

/**
 * Why a name is refused, as the text the compiler prints, or `never` when it may name a declaration: one string
 * literal of at most 100 characters, an ASCII capital and then ASCII letters and digits. That one shape keeps out
 * everything that breaks a reader of a name: white space of every kind in a log line, `#` and `:` in an OpenAPI
 * component name, `/` and `~` in a JSON pointer, a dot in a metric label. A union and a template with a hole are
 * refused first, since the law reads one literal and the type would say several; then a name too long, before the
 * walk over its characters could reach the compiler's depth limit.
 *
 * @category models
 */
export type NameProblem<N extends string> = [IsPattern<N>] extends [true]
  ? "identity: a name is written whole as a literal, with no ${...} hole"
  : true extends IsUnion<N>
    ? "identity: a name is one literal, not a union of several"
    : LongerThan<N, 100> extends true
      ? "identity: a name is at most 100 characters"
      : [N] extends [`${Upper}${infer Rest}`]
        ? AllOf<Rest, Upper | Lower | Digit> extends true
          ? never
          : "identity: a name is ASCII letters and digits after its capital (no space, dot, #, :, ~, / or other sign)"
        : "identity: a name starts with a capital A to Z"

/**
 * A record no value satisfies, whose one key carries the reason into the compiler's message.
 *
 * @category models
 */
export interface Refused<Problem extends string> {
  readonly "identity: refused": Problem
}

/**
 * Nothing when there is no problem; otherwise the refusal.
 *
 * @category models
 */
export type Refuse<Problem extends string> = [Problem] extends [never] ? unknown : Refused<Problem>

/**
 * A name a package gives one declaration. A factory that hands a caller's name on to a composer types its parameter
 * `Identity.Name<N>` with a `const N extends string`: a plain `string`, or a name built from the caller's, is
 * refused by the composer.
 *
 * @category models
 */
export type Name<N extends string> = N & Refuse<NameProblem<N>>

/**
 * `<package>/<name>`: what a declaration is called everywhere outside its file.
 *
 * @category models
 */
export type Identifier<P extends string = string, N extends string = string> = `${P}/${N}`

/**
 * What every annotation the composer makes carries beside its name: a `description`, which no declaration goes
 * without, and no `identifier` of the caller's, since the composer writes that one.
 *
 * @category models
 */
export interface Described {
  readonly description: string
  readonly identifier?: Refused<"identity: the composer writes the identifier, from the name">
}

/**
 * The record `named` makes: the caller's keys and the identifier. No title and nothing else derived.
 *
 * @category models
 */
export type Named<P extends string, N extends string, Extras extends Described> = Omit<Extras, "identifier"> & {
  readonly identifier: Identifier<P, N>
}

/**
 * Any record `named` makes, with its literal types forgotten: what a factory takes when its caller names the one
 * thing it builds. A type alias, not an interface: Effect's and the domain library's makers take a record with an
 * index signature, which an alias fits and an interface does not.
 *
 * @category models
 */
export type Annotation = {
  readonly identifier: Identifier
  readonly description: string
}

/**
 * What a schema takes from `annotate`: Effect's annotations for that schema, with a `description` and no
 * `identifier`. The keys are a declaration's, each checked against the schema's own type and type parameters:
 * `toEquivalence` and `toFormatter`, which Effect reads from any schema, and the codec keys (`toCodecArbitrary`,
 * `toCodecJson` and the other `toCodec...`), which it reads from an `S.declare` only. On any other schema a codec
 * key is accepted and read by nothing, as it is through Effect's own `annotate`.
 *
 * @category models
 */
export type SchemaExtras<Schema extends S.Top> = S.Annotations.Declaration<Schema["Type"], Schema["~type.parameters"]> &
  Described

/**
 * What `named` checks its record against: the keys Effect's annotations of a declaration name (an event's and a
 * rejection's record reaches their schema) and the keys `@alchemy.run/domain` reads from a block's record. Both are
 * read with the augmentations the program holds: `httpApiStatus` is known wherever `effect/http-api` is compiled into
 * the program, as in every package that imports `@alchemy.run/domain`.
 *
 * @category models
 */
export type BlockExtras = S.Annotations.Declaration<unknown> & { readonly httpApiCacheControl?: string } & Described

/**
 * A schema after `annotate`: what Effect's own `annotate` rebuilds, with the schema's statics (a tagged union's
 * `cases` and `match`, a helper put on with `withStatics`) kept.
 *
 * @category models
 */
export type Annotated<Schema extends S.Top> = Schema["Rebuild"] & Omit<Schema, keyof Schema["Rebuild"] | keyof S.Top>

// The keys a record type names, without its index signature: Effect's `Annotations` declares `[x: string]: unknown`,
// so any key at all fits it, and a typo (`desciption`, `exmaples`) is never an excess property.
type KnownKeys<T> = keyof { readonly [K in keyof T as string extends K ? never : number extends K ? never : K]: T[K] }

// Nothing when every key of `Extras` is one `Target` names; otherwise each stray key must hold a refusal, so the
// compiler stops at the stray property and prints the reason. A record, not a text: a text would meet the literal
// the caller wrote and collapse to `never`, and the message would lose its reason. The written keys of `Extras` are
// read, not `keyof`: a record with a hook whose parameters come from the schema (`toEquivalence: ([value]) => ...`)
// is typed in a second pass, where `Extras` is still its bound, whose index signature would refuse every key. Any
// other record with an index signature is refused whole: its keys are not written out, so a typo in it is unseen.
type OnlyKnown<Extras, Target> = [Exclude<KnownKeys<Extras>, KnownKeys<Target>>] extends [never]
  ? string extends keyof Extras
    ? Same<Extras, Target> extends true
      ? unknown
      : Refused<"identity: a record's keys are written out (this one has an index signature, which hides a typo)">
    : unknown
  : R.ReadonlyRecord<
      Exclude<KnownKeys<Extras>, KnownKeys<Target>>,
      Refused<"identity: not an annotation Effect or the domain library knows (a typo?)">
    >

// `true` when the two are one type, not merely assignable each way.
type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false

// A description is text and is not empty.
type DescriptionProblem<Extras> = Extras extends { readonly description: "" }
  ? { readonly description: Refused<"identity: a description is not empty"> }
  : unknown

// What `annotate` would turn into something else. A class (`S.Class`, `S.TaggedError`: they have `extend` and
// `fields`) comes back as Effect's rebuilt declaration, no longer a class, and an `S.Opaque` class comes back as its
// struct, its own `Type` lost. Every Effect schema has a `new` signature and, through `Function`, a `prototype`, so
// neither tells a class apart.
type NotAClass<Schema extends S.Top> = Schema extends { readonly extend: unknown; readonly fields: unknown }
  ? Refused<"identity: a class takes its name from $I.id in S.Class or S.TaggedError">
  : [Schema["Rebuild"]["Type"]] extends [Schema["Type"]]
    ? unknown
    : Refused<"identity: annotate would lose this schema's own Type (an S.Opaque class?): annotate the struct inside">

/**
 * One package's composer. `Composer` with no argument is what a factory that gives several names receives.
 *
 * @category models
 */
export interface Composer<P extends string = string> {
  /** The `package.json` name the composer was made with. */
  readonly packageName: P
  /**
   * The identifier `<package>/<name>`, its literal type kept: the identifier argument of `S.Class`, `S.TaggedError`,
   * `S.TaggedClass`, `S.Error`, `Base.extend`, `Model.Class` (`effect/schema/Model`), `Context.Service`,
   * `Context.Reference` and a middleware's `Service`.
   * Never a tagged error's tag, which stays the short name.
   */
  readonly id: <const N extends string>(name: Name<N>) => Identifier<P, N>
  /** The stable segment and class of a persisted Domain.RequestContext key, both literal names. */
  readonly requestContext: {
    /**
     * Data-first - Supply the segment and class together.
     *
     * **Example** (Naming a request context)
     *
     * ```ts
     * import * as Identity from "@beep/identity/Identity"
     *
     * const $I: Identity.Composer<"@example/library"> = Identity.make("@example/library")
     * $I.requestContext("Actor", "CurrentActor")
     * // => "@example/library/Actor/CurrentActor"
     * ```
     */
    <const G extends string, const N extends string>(segment: Name<G>, name: Name<N>): `${P}/${G}/${N}`
    /**
     * Data-last - Give the class first and the persisted segment last.
     *
     * **Example** (Providing the segment last)
     *
     * ```ts
     * import * as Identity from "@beep/identity/Identity"
     *
     * const $I: Identity.Composer<"@example/library"> = Identity.make("@example/library")
     * $I.requestContext("CurrentActor")("Actor")
     * // => "@example/library/Actor/CurrentActor"
     * ```
     */
    <const N extends string>(name: Name<N>): <const G extends string>(segment: Name<G>) => `${P}/${G}/${N}`
  }
  /**
   * The record `{ ...extras, identifier }`: the last argument of a `@alchemy.run/domain` block, and a schema's wire
   * side (`S.annotateEncoded`). Written `named("Name", { description })`; the second signature is the pipeable one
   * every function of two values has. Never a class's or an error's record, which is a plain `{ description }`,
   * and never a check's.
   */
  readonly named: {
    /**
     * Data-first: give the declaration name and annotation record together.
     *
     * **Example** (Naming a block)
     *
     * ```ts
     * import * as Identity from "@beep/identity/Identity"
     *
     * const $I: Identity.Composer<"@example/library"> = Identity.make("@example/library")
     * $I.named("Loan", { description: "A library loan" }).identifier
     * // => "@example/library/Loan"
     * ```
     */
    <const N extends string, const Extras extends BlockExtras>(
      name: Name<N>,
      extras: Extras & OnlyKnown<Extras, BlockExtras> & DescriptionProblem<Extras>
    ): Named<P, N, Extras>
    /**
     * Data-last: supply the record before the name.
     *
     * **Example** (Applying a prepared record)
     *
     * ```ts
     * import * as Identity from "@beep/identity/Identity"
     *
     * const $I: Identity.Composer<"@example/library"> = Identity.make("@example/library")
     * const nameLoan = $I.named({ description: "A library loan" })
     * nameLoan("Loan").identifier
     * // => "@example/library/Loan"
     * ```
     */
    <const Extras extends BlockExtras>(
      extras: Extras & OnlyKnown<Extras, BlockExtras> & DescriptionProblem<Extras>
    ): <const N extends string>(name: Name<N>) => Named<P, N, Extras>
  }
  /**
   * Names a plain schema and keeps its statics: `schema.pipe($I.annotate("Name", { description }))`, the last step
   * of the pipe but for the steps that keep a name (`S.brand`, a default, `S.annotateKey`, `S.annotateEncoded`,
   * `withStatics`, `S.toTaggedUnion`); a check after it would drop the name. The second signature takes the schema
   * first, which a recursive schema needs. A class is refused: it takes its name from `id`.
   */
  readonly annotate: {
    // `= never`: a call with no schema in sight (a pipeable `annotate` kept in a const) infers nothing for `Schema`,
    // and the default makes the function it returns refuse every schema, where `S.Top` would take any and forget it.
    /**
     * Data-last: name a schema at the end of its pipe.
     *
     * **Example** (Naming a schema in a pipe)
     *
     * ```ts
     * import * as S from "effect/Schema"
     * import * as Identity from "@beep/identity/Identity"
     *
     * const $I: Identity.Composer<"@example/library"> = Identity.make("@example/library")
     * const Title = S.String.pipe($I.annotate("Title", { description: "A book title" }))
     * S.resolveAnnotations(Title)?.identifier
     * // => "@example/library/Title"
     * ```
     */
    <const N extends string, const Extras extends SchemaExtras<Schema>, Schema extends S.Top = never>(
      name: Name<N>,
      extras: Extras & OnlyKnown<Extras, SchemaExtras<Schema>> & DescriptionProblem<Extras>
    ): (self: Schema & NotAClass<Schema>) => Annotated<Schema>
    /**
     * Data-first: pass the schema before the name and its annotations.
     *
     * **Example** (Naming a schema directly)
     *
     * ```ts
     * import * as S from "effect/Schema"
     * import * as Identity from "@beep/identity/Identity"
     *
     * const $I: Identity.Composer<"@example/library"> = Identity.make("@example/library")
     * const Title = $I.annotate(S.String, "Title", { description: "A book title" })
     * S.resolveAnnotations(Title)?.identifier
     * // => "@example/library/Title"
     * ```
     */
    <Schema extends S.Top, const N extends string, const Extras extends SchemaExtras<Schema>>(
      self: Schema & NotAClass<Schema>,
      name: Name<N>,
      extras: Extras & OnlyKnown<Extras, SchemaExtras<Schema>> & DescriptionProblem<Extras>
    ): Annotated<Schema>
  }
}

// Copies the source schema's own statics onto the schema Effect rebuilt: `keepStatics(source, rebuilt)`, or
// `pipe(source, keepStatics(rebuilt))`. Each static keeps its descriptor, so a getter stays a getter and is not read.
const keepStatics: {
  <Schema extends S.Top>(rebuilt: Schema["Rebuild"]): (source: Schema) => Annotated<Schema>
  <Schema extends S.Top>(source: Schema, rebuilt: Schema["Rebuild"]): Annotated<Schema>
} = dual(2, <Schema extends S.Top>(source: Schema, rebuilt: Schema["Rebuild"]): Annotated<Schema> => {
  for (const key of Reflect.ownKeys(source)) {
    // A key the rebuilt schema has, its own or from Effect's prototype, is Effect's and is never carried over. That
    // covers `make`, `makeEffect` and `makeOption`, which Effect caches on a schema at first read and which would
    // otherwise be the source's, and whatever a later Effect adds to its prototype, with no list here to keep.
    if (Reflect.has(rebuilt, key)) continue
    const descriptor = O.fromUndefinedOr(Reflect.getOwnPropertyDescriptor(source, key))
    // A define is refused only when a schema's own `rebuild` returns an object that takes no new key; the static is
    // then missing though its type says it is there. No schema kind does that, and nothing here throws.
    if (O.isSome(descriptor)) Reflect.defineProperty(rebuilt, key, descriptor.value)
  }
  // decision: carry-the-composer-approval-to-its-final-path
  // The one compiler claim of the package: the copy above is what makes the statics present,
  // and the type-checker cannot follow a copy of property descriptors. `Annotated` names exactly the keys the loop
  // carries over.
  return unsafeAssert<Annotated<Schema>>(
    rebuilt,
    "annotate copied the source schema's statics onto Effect's rebuilt schema; a copy of property descriptors is not visible to the type-checker."
  )
})

/**
 * The composer of the package `packageName`: the one call of a package's `identity.ts`, its argument the
 * `package.json` name written as a literal.
 *
 * @category constructors
 */
export const make = <const P extends string>(packageName: P & Refuse<PackageNameProblem<P>>): Composer<P> => {
  const root: P = packageName

  const id = <const N extends string>(name: Name<N>): Identifier<P, N> => {
    const segment: N = name
    return `${root}/${segment}`
  }

  const named: Composer<P>["named"] = dual(
    2,
    <const N extends string, const Extras extends BlockExtras>(name: Name<N>, extras: Extras): Named<P, N, Extras> => ({
      ...extras,
      identifier: id(name)
    })
  )

  const annotate: Composer<P>["annotate"] = dual(
    3,
    <Schema extends S.Top, const N extends string>(
      self: Schema,
      name: Name<N>,
      extras: SchemaExtras<Schema>
    ): Annotated<Schema> => keepStatics(self, self.annotate({ ...extras, identifier: id(name) }))
  )

  const requestContext: Composer<P>["requestContext"] = dual(
    2,
    <const G extends string, const N extends string>(segment: Name<G>, name: Name<N>): `${P}/${G}/${N}` => {
      const group: G = segment
      const leaf: N = name
      return `${root}/${group}/${leaf}`
    }
  )

  return { packageName: root, id, requestContext, named, annotate }
}
