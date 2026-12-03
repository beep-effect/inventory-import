/**
 * The types this review would write in `Identity.ts` instead, each closing a hole the reproductions beside it put on
 * record. Only types: the run time of `Identity.make` is unchanged, and `proposed.test-d.ts` shows the probe
 * package's `$I` is assignable to `Composer` below with no assertion, so the narrower types are a sound reading of
 * the same functions.
 *
 * @packageDocumentation
 */
import type * as S from "effect/Schema"

import type * as Identity from "../../Identity.ts"

type Upper =
  | "A"
  | "B"
  | "C"
  | "D"
  | "E"
  | "F"
  | "G"
  | "H"
  | "I"
  | "J"
  | "K"
  | "L"
  | "M"
  | "N"
  | "O"
  | "P"
  | "Q"
  | "R"
  | "S"
  | "T"
  | "U"
  | "V"
  | "W"
  | "X"
  | "Y"
  | "Z"
type Lower = Lowercase<Upper>
type Digit = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9"

type AllOf<Text extends string, Allowed extends string> = Text extends ""
  ? true
  : Text extends `${infer First}${infer Rest}`
    ? First extends Allowed
      ? AllOf<Rest, Allowed>
      : false
    : false

/** `true` when `T` is a union of two or more members. */
type IsUnion<T, U = T> = T extends unknown ? ([U] extends [T] ? false : true) : never

/**
 * `true` when `T` is `string` or a template with a hole (`${string}Id`): a record keyed by it has an index signature,
 * so `{}` fits it, which no record keyed by a written literal allows.
 */
type IsPattern<T extends string> = {} extends Record<T, 1> ? true : false

/**
 * Why a name is refused, or `never`. Unlike the design's, it reads the name as one whole literal (a union and a
 * template with a hole are refused before anything distributes over them) and accepts only what every name of the
 * repository's source already is: an ASCII capital, then ASCII letters and digits (1,033 of 1,033 names given by
 * today's composer outside `packages/foundation` and tests). That one rule refuses white space of every kind (tab,
 * newline, carriage return, U+00A0, U+2028), a dot, `#`, `:`, `~`, `/`, an emoji, a small first letter and a digit
 * first, each of which breaks one of a JSON pointer, an OpenAPI component name, a log line or a metric name.
 *
 * @category models
 */
export type NameProblem<N extends string> = [IsPattern<N>] extends [true]
  ? "identity: a name is written whole as a literal, with no ${...} hole"
  : true extends IsUnion<N>
    ? "identity: a name is one literal, not a union of several"
    : [N] extends [`${Upper}${infer Rest}`]
      ? AllOf<Rest, Upper | Lower | Digit> extends true
        ? never
        : "identity: a name is ASCII letters and digits after its capital (no space, dot, #, :, ~, / or other sign)"
      : "identity: a name starts with a capital A to Z"

/** @category models */
export type Name<N extends string> = N & Identity.Refuse<NameProblem<N>>

/**
 * Why a package name is refused, or `never`: the design's rule, with three holes closed. A union is refused, `~` is
 * refused (npm refuses it in a new name: validate-npm-package-name's "special characters" rule), and a name longer
 * than npm's 214 characters is refused, before the design's walk runs: that walk reaches the compiler's depth limit at
 * 999 characters in one part and then prints TS2589, not a reason (`package-name.test-d.ts`).
 *
 * @category models
 */
export type PackageNameProblem<P extends string> = string extends P
  ? "identity: the package name is a string literal"
  : true extends IsUnion<P>
    ? "identity: the package name is one literal, not a union of several"
    // The length first: it stops at the 215th character, where the design's walk would go on to the compiler's depth
    // limit (TS2589 at 999 characters in one part) and print that instead of a reason.
    : LongerThan214<P> extends true
      ? "identity: npm allows at most 214 characters in a package name"
      : P extends `${string}~${string}`
        ? "identity: npm refuses ~ in a new package name"
        : Identity.PackageNameProblem<P>

/** `true` past 214 characters: one character a step, stopping at the 215th. */
type LongerThan214<P extends string, Count extends ReadonlyArray<unknown> = []> = Count["length"] extends 215 ? true
  : P extends `${string}${infer Rest}` ? LongerThan214<Rest, readonly [...Count, unknown]>
  : false

/**
 * Keys a record type names, without its index signature: Effect's `Annotations` declares `[x: string]: unknown`, so
 * any key at all fits it and a typo (`desciption`, `exmaples`) is never an excess property.
 */
type KnownKeys<T> = keyof { [K in keyof T as string extends K ? never : number extends K ? never : K]: T[K] }

/**
 * Nothing when every key of `Extras` is one `Target` names; otherwise each stray key must also be a record no value
 * is, so the compiler stops at the stray property and prints the reason. A record, not a string: a string refusal
 * meets the literal the caller wrote and collapses to `never`, and the message loses its reason.
 */
type OnlyKnown<Extras, Target> = [Exclude<keyof Extras, KnownKeys<Target>>] extends [never]
  ? unknown
  : {
    readonly [K in Exclude<keyof Extras, KnownKeys<Target>>]: {
      readonly "identity: refused": "identity: not an annotation Effect or the domain library knows (a typo?)"
    }
  }

/** A description is text and is not empty. */
type DescriptionProblem<Extras> = Extras extends { readonly description: "" }
  ? { readonly description: { readonly "identity: refused": "identity: a description is not empty" } }
  : unknown

/**
 * What `named` checks its record against. Its receiver is not known where `named` is called (a filter, a domain
 * block), so this is the union of the keys the two receivers name: Effect's filter annotations and
 * `@alchemy.run/domain`'s (whose `Annotations` has no index signature, so a typo written plainly in a block is
 * refused there, and was accepted once it went through `named`).
 */
export type NamedTarget = S.Annotations.Filter &
  S.Annotations.Declaration<unknown> & { readonly httpApiCacheControl?: string }

/**
 * What `annotate` would turn into something else. A class (`S.Class`, `S.TaggedError`: they have `extend` and
 * `fields`) comes back as Effect's rebuilt declaration, no longer a class; an `S.Opaque` class comes back as its
 * struct, its opaque `Type` lost. Every Effect schema has a `new(_: never)` signature and a `prototype` through
 * `Function`, so neither tells a class apart.
 */
type NotAClass<Schema extends S.Top> = Schema extends { readonly extend: unknown; readonly fields: unknown }
  ? {
    readonly "identity: refused": "identity: a class takes its name from $I.id in S.Class or S.TaggedError"
  }
  : [Schema["Rebuild"]["Type"]] extends [Schema["Type"]] ? unknown
  : {
    readonly "identity: refused": "identity: annotate would lose this schema's own Type (an S.Opaque class?): annotate the struct inside"
  }

/**
 * The composer, with the design's runtime and narrower types: one-literal names of one shape, records with only
 * keys their receiver knows and a description that is not empty, and no `annotate` on a class.
 *
 * @category models
 */
export interface Composer<P extends string = string> {
  readonly packageName: P
  readonly id: <const N extends string>(name: Name<N>) => Identity.Identifier<P, N>
  readonly named: {
    <const N extends string, const Extras extends Identity.Described>(
      name: Name<N>,
      extras: Extras & OnlyKnown<Extras, NamedTarget> & DescriptionProblem<Extras>
    ): Identity.Named<P, N, Extras>
    <const Extras extends Identity.Described>(
      extras: Extras & OnlyKnown<Extras, NamedTarget> & DescriptionProblem<Extras>
    ): <const N extends string>(name: Name<N>) => Identity.Named<P, N, Extras>
  }
  readonly annotate: {
    // `= never`: a call with no schema in sight (a pipeable `annotate` stored in a const) infers nothing for `Schema`,
    // and the default makes the function it returns refuse every schema instead of taking any as `S.Top`.
    <const N extends string, const Extras extends Identity.SchemaExtras<Schema>, Schema extends S.Top = never>(
      name: Name<N>,
      extras: Extras & OnlyKnown<Extras, Identity.SchemaExtras<Schema>> & DescriptionProblem<Extras>
    ): (self: Schema & NotAClass<Schema>) => Identity.Annotated<Schema>
    <Schema extends S.Top, const N extends string, const Extras extends Identity.SchemaExtras<Schema>>(
      self: Schema & NotAClass<Schema>,
      name: Name<N>,
      extras: Extras & OnlyKnown<Extras, Identity.SchemaExtras<Schema>> & DescriptionProblem<Extras>
    ): Identity.Annotated<Schema>
  }
}

/**
 * The design's composer read through the narrower types above. The functions are the same objects; only their types
 * narrow.
 *
 * @category constructors
 */
export const narrow = <P extends string>(composer: Identity.Composer<P>): Composer<P> =>
  // The checker cannot relate two deferred conditional types (`Identity.Name<N>` and `Name<N>` above) across a
  // generic signature, so it refuses the assignment even where each `Name` here is a subset of the design's: every
  // name this one accepts is a literal the design's accepts. `proposed.test.ts` runs the narrowed composer against
  // the design's and finds the same results.
  composer as unknown as Composer<P>
