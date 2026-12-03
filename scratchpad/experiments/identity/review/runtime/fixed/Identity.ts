/**
 * The names a package gives its declarations.
 *
 * A package has one composer, made in `src/internal/identity.ts` by one call that takes its `package.json` name. An
 * identifier is that name, a `/` and the declaration's own name: `@inventory/kernel/Role`. The composer has three
 * verbs, one for each thing Effect's constructors (and `@alchemy.run/domain`'s makers) take, and the constructor
 * stays at the call site, so a reader, the Effect language service and the repository's laws all see Effect.
 *
 * ```ts
 * // src/internal/identity.ts
 * export const $I = Identity.make("@inventory/kernel")
 *
 * // id: where a string is taken
 * class Count extends S.Class<Count, Brand>($I.id("Count"))(fields, { description }) {}
 * class Clock extends Context.Service<Clock, ClockShape>()($I.id("Clock")) {}
 *
 * // annotate: in a plain schema's pipe
 * const Role = LiteralKit(["admin", "viewer"]).pipe($I.annotate("Role", { description }))
 *
 * // named: where a record is taken
 * const even = S.makeFilter(isEven, $I.named("Even", { description }))
 * class Counted extends Domain.Event("Counted", fields, $I.named("Counted", { description })) {}
 * ```
 *
 * What it leaves to the identity law, which reads the literal at each call: that the name equals the class, const,
 * tag or block it names, that a name is given once in a package, that the package name equals `package.json`, and
 * that an `S.Class` or `S.TaggedError` record has a description.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as Str from "effect/String"

type Lower =
  | "a"
  | "b"
  | "c"
  | "d"
  | "e"
  | "f"
  | "g"
  | "h"
  | "i"
  | "j"
  | "k"
  | "l"
  | "m"
  | "n"
  | "o"
  | "p"
  | "q"
  | "r"
  | "s"
  | "t"
  | "u"
  | "v"
  | "w"
  | "x"
  | "y"
  | "z"
type Digit = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9"
type NpmCharacter = Lower | Digit | "-" | "." | "_" | "~"

type AllNpm<Text extends string> = Text extends ""
  ? true
  : Text extends `${infer First}${infer Rest}`
    ? First extends NpmCharacter
      ? AllNpm<Rest>
      : false
    : false

type NpmPart<Text extends string> = Text extends ""
  ? false
  : Text extends `.${string}` | `_${string}`
    ? false
    : AllNpm<Text>

/**
 * Why a package name is refused, as the text the compiler prints, or `never` when it is an npm name: `@scope/name`
 * or `name`, in small letters, digits and `- . _ ~`. The identity law compares the literal with `package.json`; the
 * type only refuses what could never be one.
 *
 * @category models
 */
export type PackageNameProblem<P extends string> = string extends P
  ? "identity: the package name is a string literal"
  : P extends `@${infer Scope}/${infer Rest}`
    ? NpmPart<Scope> extends true
      ? NpmPart<Rest> extends true
        ? never
        : "identity: the part after the scope is not an npm name (small letters, digits, - . _ ~, no further /)"
      : "identity: the scope is not an npm name"
    : NpmPart<P> extends true
      ? never
      : "identity: not an npm package name (small letters, digits, - . _ ~; a scope is @scope/name)"

/**
 * Why a name is refused, as the text the compiler prints, or `never` when it may name a declaration: a string
 * literal, not empty, one segment (the `/` separates the package from the name) and with no white space.
 *
 * @category models
 */
export type NameProblem<N extends string> = string extends N
  ? "identity: a name is a string literal"
  : N extends ""
    ? "identity: a name is not empty"
    : N extends `${string}/${string}`
      ? "identity: a name is one segment, with no /"
      : N extends `${string} ${string}` | `${string}\n${string}` | `${string}\t${string}`
        ? "identity: a name holds no white space"
        : never

/**
 * Nothing when there is no problem; otherwise a record no string satisfies, whose one key carries the reason into
 * the compiler's message.
 *
 * @category models
 */
export type Refuse<Problem extends string> = [Problem] extends [never]
  ? unknown
  : { readonly "identity: refused": Problem }

/**
 * A name a package gives one declaration. A factory that hands a caller's name on to a composer types its parameter
 * `Identity.Name<N>`.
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
  readonly identifier?: never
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
 * thing it builds.
 *
 * @category models
 */
export interface Annotation {
  readonly identifier: Identifier
  readonly description: string
}

/**
 * What a schema takes from `annotate`: Effect's own annotations for that schema (so `examples` and `default` are
 * checked against its type), with a `description` and no `identifier`.
 *
 * @category models
 */
export type SchemaExtras<Schema extends S.Top> = S.Annotations.Bottom<Schema["Type"], Schema["~type.parameters"]> &
  Described

/**
 * A schema after `annotate`: what Effect's own `annotate` rebuilds, with the schema's statics (a `LiteralKit`'s
 * `Enum` and `is`, a tagged union's `cases` and `match`) kept.
 *
 * @category models
 */
export type Annotated<Schema extends S.Top> = Schema["Rebuild"] & Omit<Schema, keyof Schema["Rebuild"] | keyof S.Top>

/**
 * Nothing for a plain schema; a refusal for a class (`S.Class`, `S.TaggedError`, an `S.Opaque` class). A class keeps
 * its statics on the class it extends, not on itself, so what `annotate` would hand back has none of them (`fields`,
 * `identifier`, a tagged union's `cases`) while its type says it has: a class is named by `$I.id`, or its inner
 * schema by `annotate` before `S.Opaque` takes it.
 *
 * @category models
 */
// Every schema's type has a construct signature (Effect's, so a class can extend it); only a class has `prototype`.
export type NotAClass<Schema> = "prototype" extends keyof Schema
  ? Refuse<"identity: a class is named by $I.id, or its inner schema by annotate">
  : unknown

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
   * `S.TaggedClass`, `S.Error`, `Base.extend`, `Context.Service`, `Context.Reference` and a middleware's `Service`.
   */
  readonly id: <const N extends string>(name: Name<N>) => Identifier<P, N>
  /**
   * The record `{ ...extras, identifier }`, where a record is taken: a check (`S.makeFilter`, `S.isPattern`) and the
   * last argument of a `@alchemy.run/domain` block. Written `named("Name", { description })`; the second signature
   * is the pipeable one every function of two values has.
   */
  readonly named: {
    <const N extends string, const Extras extends Described>(name: Name<N>, extras: Extras): Named<P, N, Extras>
    <const Extras extends Described>(extras: Extras): <const N extends string>(name: Name<N>) => Named<P, N, Extras>
  }
  /**
   * Names a plain schema and keeps its statics, wherever it stands in the pipe:
   * `schema.pipe($I.annotate("Name", { description }))`. The second signature takes the schema first.
   */
  readonly annotate: {
    <Schema extends S.Top, const N extends string>(
      name: Name<N>,
      extras: SchemaExtras<Schema>
    ): (self: Schema & NotAClass<Schema>) => Annotated<Schema>
    <Schema extends S.Top, const N extends string>(
      self: Schema & NotAClass<Schema>,
      name: Name<N>,
      extras: SchemaExtras<Schema>
    ): Annotated<Schema>
  }
}

// A key the rebuilt schema has, its own or from Effect's prototype, is Effect's: never carried over. That covers the
// members Effect's prototype caches on first read (`make`, `makeEffect`, `makeOption`, which would otherwise be the
// old schema's) and whatever member a later Effect adds there, with no list to keep in step.
const keepStatics = <Schema extends S.Top>(source: Schema, rebuilt: Schema["Rebuild"]): Annotated<Schema> => {
  for (const key of Reflect.ownKeys(source)) {
    if (Reflect.has(rebuilt, key)) continue
    const descriptor = Reflect.getOwnPropertyDescriptor(source, key)
    // `rebuilt` is the object `annotate` has just made and does not have the key. A define is refused only when a
    // schema's own `rebuild` returns an object that takes no new key; the static is then missing, and its type still
    // says it is there. Nothing throws.
    if (descriptor !== undefined) Reflect.defineProperty(rebuilt, key, descriptor)
  }
  // The one assertion of the package: the copy above is what makes the statics present, and the type-checker cannot
  // follow a copy of property descriptors. `Annotated` names exactly the keys the loop carries over.
  return rebuilt as Annotated<Schema>
}

/**
 * The composer of the package `packageName`: the one call of `src/internal/identity.ts`, its argument the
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
    <const N extends string, const Extras extends Described>(name: Name<N>, extras: Extras): Named<P, N, Extras> => ({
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

  return { packageName: root, id, named, annotate }
}

/**
 * The name at the end of an identifier: `Role` of `@inventory/kernel/Role`, and `Role` of a bare `Role`. None when
 * nothing follows the last `/` (`""`, `"@inventory/kernel/"`). For a log line, a metric label or an OpenAPI component,
 * where the package would be noise.
 *
 * @category getters
 */
export const nameOf = (identifier: string): O.Option<string> =>
  O.filter(O.some(A.lastNonEmpty(Str.split(identifier, "/"))), Str.isNonEmpty)
