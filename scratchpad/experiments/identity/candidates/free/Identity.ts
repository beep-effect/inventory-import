/**
 * Names for what a package declares: `<npm package name>/<Name>`, and nothing between.
 *
 * The whole surface is one constructor, two verbs on what it returns, one reader and the types they need. The
 * composer never wraps an Effect constructor and never touches a schema: it only makes the arguments Effect's own
 * constructors already take (a string where Effect wants a string, a record where Effect wants a record). Whatever
 * TypeScript cannot see (that a name agrees with the class or const it names, that a name is declared once) is the
 * law's, and the law's autofix writes it.
 *
 * @packageDocumentation
 */
import { dual } from "effect/Function"
import * as A from "effect/Array"
import * as Str from "effect/String"

// ---------------------------------------------------------------------------------------------------------------------
// Types: what a package name and a name may be, refused at the call with the reason in the message.
// ---------------------------------------------------------------------------------------------------------------------

type Lower =
  | "a" | "b" | "c" | "d" | "e" | "f" | "g" | "h" | "i" | "j" | "k" | "l" | "m"
  | "n" | "o" | "p" | "q" | "r" | "s" | "t" | "u" | "v" | "w" | "x" | "y" | "z"
type Digit = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9"
/** The characters npm allows in a scope or a name (lower case: npm refuses a new name with capitals). */
type NpmCharacter = Lower | Digit | "-" | "." | "_" | "~"

type AllNpm<S extends string> = S extends ""
  ? true
  : S extends `${infer C}${infer R}`
    ? C extends NpmCharacter
      ? AllNpm<R>
      : false
    : false

/** One part of an npm name: not empty, not starting with "." or "_", npm characters only. */
type NpmPart<S extends string> = S extends "" ? false : S extends `.${string}` | `_${string}` ? false : AllNpm<S>

/**
 * Why a string is not an npm package name, or `never` when it is one. A widened `string` is refused: the law compares
 * the literal with `package.json`, so the argument must be one.
 *
 * @category models
 */
export type PackageNameProblem<P extends string> = string extends P
  ? "identity: the package name is a string literal"
  : P extends `@${infer Scope}/${infer Rest}`
    ? NpmPart<Scope> extends true
      ? NpmPart<Rest> extends true
        ? never
        : "identity: the part after the scope is not an npm name (lower case, digits, - . _ ~, no further /)"
      : "identity: the scope is not an npm name"
    : NpmPart<P> extends true
      ? never
      : "identity: not an npm package name (lower case, digits, - . _ ~; a scope is @scope/name)"

/**
 * Why a string cannot be a name, or `never` when it can. A name is one segment: not empty, no "/", no white space,
 * and a literal, since the law reads it.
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
 * `unknown` when there is no problem (so `X & Refuse<never>` is `X`), else a record whose one key is the reason: the
 * argument is then not assignable and the compiler prints the reason.
 *
 * @category models
 */
export type Refuse<Problem extends string> = [Problem] extends [never] ? unknown : { readonly "identity: refused": Problem }

/**
 * A name a factory takes on to a composer: the literal, held to the same rule as a name written at the call.
 *
 * @category models
 */
export type Name<N extends string> = N & Refuse<NameProblem<N>>

/**
 * A package's identifier for one name: `<package>/<Name>`.
 *
 * @category models
 */
export type Identifier<P extends string = string, N extends string = string> = `${P}/${N}`

/**
 * What every annotation of ours says: what the thing is. All 1,458 of today's annotation calls give one.
 *
 * @category models
 */
export interface Described {
  readonly description: string
  /** The identifier is the composer's to write; a record that brings its own is refused. */
  readonly identifier?: never
}

/**
 * The record `named` returns: the caller's annotations, with the identifier added.
 *
 * @category models
 */
export type Named<P extends string, N extends string, Ann extends Described> = Omit<Ann, "identifier"> & {
  readonly identifier: Identifier<P, N>
}

/**
 * The smallest thing a factory needs when one name is enough: an annotation record made at the call site, where the
 * law can read its literal name.
 *
 * @category models
 */
export type Annotation = {
  readonly identifier: Identifier
  readonly description: string
}

/**
 * A package's one composer.
 *
 * @category models
 */
export interface Composer<P extends string> {
  /** The npm name it was made with, as `package.json` gives it. */
  readonly packageName: P
  /**
   * The identifier for a name, with its literal type kept: the first argument of `S.Class`, `S.TaggedError`,
   * `S.TaggedClass`, `S.Error`, `Context.Service`, `Context.Reference` and `HttpApiMiddleware.Service`.
   */
  readonly id: <const N extends string>(name: Name<N>) => Identifier<P, N>
  /**
   * An annotation record: the caller's annotations (a `description` at least) and the identifier. It goes where
   * Effect or `@alchemy.run/domain` takes a record: `.annotate(...)`, `S.annotate(...)`, a check's annotations, a
   * block's last argument. Data-first `named(name, annotations)`, or data-last `named(annotations)(name)`.
   */
  readonly named: {
    <const Ann extends Described>(
      annotations: Ann
    ): <const N extends string>(name: Name<N>) => Named<P, N, Ann>
    <const N extends string, const Ann extends Described>(name: Name<N>, annotations: Ann): Named<P, N, Ann>
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Values
// ---------------------------------------------------------------------------------------------------------------------

/**
 * A package's composer, from the name its `package.json` gives. Written once, in `src/internal/identity.ts`:
 *
 * ```ts
 * export const $I = Identity.make("@inventory/kernel")
 * ```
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
    <const N extends string, const Ann extends Described>(name: Name<N>, annotations: Ann): Named<P, N, Ann> => ({
      ...annotations,
      identifier: id(name)
    })
  )
  return { packageName: root, id, named }
}

/**
 * The name an identifier ends with (`@inventory/kernel/Forbidden` gives `Forbidden`): what a reader shows a person
 * where the whole path is noise, such as an OpenAPI component name. A string with no "/" is its own name.
 *
 * @category getters
 */
export const nameOf = (identifier: string): string => A.lastNonEmpty(Str.split(identifier, "/"))
