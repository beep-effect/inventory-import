/**
 * What the type-checker holds of the composer: literal types kept, and each misuse refused with its reason. Read by
 * the package's type-check (`tsconfig.test.json` takes `test`), never run: vitest runs only `*.test.ts`.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Equivalence from "effect/Equivalence"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as SchemaAST from "effect/SchemaAST"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"

import { expectTypeOf } from "vitest"

import * as Identity from "@beep/identity/Identity"

import { $I } from "./probe.ts"
import { Count, Shelf, ShelfMissing, Shelves, Stock, StoreOnly, Verbose } from "./scenarios.ts"

// Literal types are kept where Effect keeps them: the identifier, a service's key, the record's identifier.
expectTypeOf($I.id("Role")).toEqualTypeOf<"@inventory/probe/Role">()
expectTypeOf(Shelves.key).toEqualTypeOf<"@inventory/probe/Shelves">()
expectTypeOf(StoreOnly.key).toEqualTypeOf<string>() // HttpApiMiddleware.Service types its static key as `string`
expectTypeOf(Verbose.key).toEqualTypeOf<string>() // Context.Reference types its key as `string`: Effect's, not ours
expectTypeOf($I.named("Role", { description: "d" }).identifier).toEqualTypeOf<"@inventory/probe/Role">()
expectTypeOf($I.named("Role", { description: "d" }).description).toEqualTypeOf<"d">()
expectTypeOf($I.packageName).toEqualTypeOf<"@inventory/probe">()

// A schema's statics survive in the type as at run time: a tagged union's cases.
expectTypeOf<keyof typeof Stock.cases>().toEqualTypeOf<"Empty" | "Stocked">()

// The smallest type a factory receives: any package's composer is one.
expectTypeOf($I).toExtend<Identity.Composer>()

// A record `named` made is what a factory may take and hand to a block.
const handedOn: Identity.Annotation = $I.named("Role", { description: "d" })
expectTypeOf(handedOn.identifier).toEqualTypeOf<`${string}/${string}`>()

// A refusal carries its reason: the compiler prints the sentence, not `never`.
expectTypeOf<Identity.NameProblem<"Role">>().toEqualTypeOf<never>()
expectTypeOf<Identity.NameProblem<"Role2">>().toEqualTypeOf<never>()
expectTypeOf<Identity.NameProblem<"">>().toEqualTypeOf<"identity: a name starts with a capital A to Z">()
expectTypeOf<Identity.NameProblem<"role">>().toEqualTypeOf<"identity: a name starts with a capital A to Z">()
expectTypeOf<Identity.NameProblem<"9Lives">>().toEqualTypeOf<"identity: a name starts with a capital A to Z">()
type AfterCapital =
  "identity: a name is ASCII letters and digits after its capital (no space, dot, #, :, ~, / or other sign)"
expectTypeOf<Identity.NameProblem<"Shelf/Count">>().toEqualTypeOf<AfterCapital>()
expectTypeOf<Identity.NameProblem<"Shelf Count">>().toEqualTypeOf<AfterCapital>()
expectTypeOf<Identity.NameProblem<"Shelf\rCount">>().toEqualTypeOf<AfterCapital>()
expectTypeOf<Identity.NameProblem<"Shelf Count">>().toEqualTypeOf<AfterCapital>()
expectTypeOf<Identity.NameProblem<"Shelf.Count">>().toEqualTypeOf<AfterCapital>()
expectTypeOf<Identity.NameProblem<"Shelf#1">>().toEqualTypeOf<AfterCapital>()
expectTypeOf<Identity.NameProblem<"Shelf:Count">>().toEqualTypeOf<AfterCapital>()
expectTypeOf<Identity.NameProblem<"Shelf_Count">>().toEqualTypeOf<AfterCapital>()
expectTypeOf<
  Identity.NameProblem<"A" | "B">
>().toEqualTypeOf<"identity: a name is one literal, not a union of several">()
expectTypeOf<
  Identity.NameProblem<string>
>().toEqualTypeOf<"identity: a name is written whole as a literal, with no ${...} hole">()
expectTypeOf<
  Identity.NameProblem<`${string}Id`>
>().toEqualTypeOf<"identity: a name is written whole as a literal, with no ${...} hole">()
expectTypeOf<Identity.PackageNameProblem<"@inventory/probe">>().toEqualTypeOf<never>()
expectTypeOf<Identity.PackageNameProblem<"@beep/repo-cli">>().toEqualTypeOf<never>()
expectTypeOf<
  Identity.PackageNameProblem<string>
>().toEqualTypeOf<"identity: the package name is written whole as a literal">()
expectTypeOf<
  Identity.PackageNameProblem<"@a/b" | "@c/d">
>().toEqualTypeOf<"identity: the package name is one literal, not a union of several">()

// A name is refused.
declare const fromSomewhere: string
declare const oneOfTwo: "A" | "B"
declare const shelfNumber: number
expectTypeOf($I.requestContext("Actor", "CurrentActor")).toEqualTypeOf<"@inventory/probe/Actor/CurrentActor">()
expectTypeOf($I.requestContext("CurrentActor")("Actor")).toEqualTypeOf<"@inventory/probe/Actor/CurrentActor">()
// @ts-expect-error a segment must be one literal
$I.requestContext(fromSomewhere, "CurrentActor")
// @ts-expect-error the class must be one literal
$I.requestContext("Actor", oneOfTwo)
// @ts-expect-error interpolated segment
$I.requestContext(`Shelf${shelfNumber}`, "CurrentActor")
// @ts-expect-error invalid class
$I.requestContext("Actor", "current/Actor")
// @ts-expect-error empty segment
$I.requestContext("", "CurrentActor")
// @ts-expect-error a name nobody wrote as a literal
$I.id(fromSomewhere)
// @ts-expect-error a union of two names
$I.id(oneOfTwo)
// @ts-expect-error an empty name
$I.id("")
// @ts-expect-error a name with a "/"
$I.id("Shelf/Count")
// @ts-expect-error a name with white space
$I.id("Shelf Count")
// @ts-expect-error a name that starts small
$I.id("role")
// @ts-expect-error a name with a "/", in a record
$I.named("A/b", { description: "d" })

// @ts-expect-error a name with a `${number}` hole
$I.id(`Shelf${shelfNumber}`)
// @ts-expect-error a union of names given as the type argument
$I.id<"A" | "B">("A")

// A name past 100 characters is refused for its length, with a reason, not with TS2589 (too deep).
type Ten = "AAAAAAAAAA"
type Hundred = `${Ten}${Ten}${Ten}${Ten}${Ten}${Ten}${Ten}${Ten}${Ten}${Ten}`
type TwelveHundred =
  `${Hundred}${Hundred}${Hundred}${Hundred}${Hundred}${Hundred}${Hundred}${Hundred}${Hundred}${Hundred}${Hundred}${Hundred}`
expectTypeOf<Identity.NameProblem<Hundred>>().toEqualTypeOf<never>()
expectTypeOf<Identity.NameProblem<`${Hundred}A`>>().toEqualTypeOf<"identity: a name is at most 100 characters">()
expectTypeOf<Identity.NameProblem<TwelveHundred>>().toEqualTypeOf<"identity: a name is at most 100 characters">()
declare const twelveHundred: TwelveHundred
// @ts-expect-error a name of 1,200 characters
$I.id(twelveHundred)

// A record is refused.
// @ts-expect-error no description
$I.named("Role", {})
// @ts-expect-error an empty description
$I.named("Role", { description: "" })
// @ts-expect-error an identifier of the caller's own
$I.named("Role", { description: "d", identifier: "Role" })
// @ts-expect-error a key nothing reads: a misspelt description beside the real one
$I.named("Role", { description: "d", desciption: "e" })
// @ts-expect-error a misspelt key, in the pipeable `named`
$I.named({ description: "d", desciption: "e" })("Role")
// @ts-expect-error an empty description, in the pipeable `named`
$I.named({ description: "" })("Role")
// @ts-expect-error no description on a schema either
S.String.pipe($I.annotate("Word", {}))
// @ts-expect-error an empty description on a schema
S.String.pipe($I.annotate("Word", { description: "" }))
// @ts-expect-error an empty description, data-first
$I.annotate(S.String, "Word", { description: "" })
// @ts-expect-error a description that is not text
$I.annotate(S.String, "Word", { description: 1 })
// @ts-expect-error examples of the wrong type for the schema
$I.annotate(S.String, "Word", { description: "d", examples: [1] })
// @ts-expect-error a misspelt key, which Effect's own index signature would let through
$I.annotate(S.String, "Word", { description: "d", exmaples: ["x"] })
// @ts-expect-error the same in a pipe
S.String.pipe($I.annotate("Word", { description: "d", exmaples: ["x"] }))

// A record whose keys are not written out is refused whole: an index signature would hide a typo inside it.
declare const looseRecord: { readonly description: string; readonly [key: string]: unknown }
// @ts-expect-error a record with an index signature, in a pipe
S.String.pipe($I.annotate("Word", looseRecord))
// @ts-expect-error a record with an index signature, data-first
$I.annotate(S.String, "Word", looseRecord)
// @ts-expect-error a record with an index signature, through `named`
$I.named("Role", looseRecord)
// @ts-expect-error an identifier of the caller's own on a schema, data-first
$I.annotate(S.String, "Word", { description: "d", identifier: "Word" })

// The codec keys Effect reads from any schema's AST (`toCodecArbitrary`, `toEquivalence`, `toFormatter`) are known,
// each typed by the schema's own type and type parameters: an `S.declare` is named with `annotate` like any schema.
const isWord = (input: unknown): input is string => typeof input === "string"
declare const drawWord: SchemaAST.Link
S.declare(isWord).pipe($I.annotate("Word", { description: "d", toCodecArbitrary: () => drawWord }))
S.declare(isWord).pipe($I.annotate("Word", { description: "d", toEquivalence: () => Equivalence.String }))
S.declare(isWord).pipe($I.annotate("Word", { description: "d", toFormatter: () => (word: string) => word }))
$I.annotate(S.declare(isWord), "Word", { description: "d", toCodecArbitrary: () => drawWord })
// A declaration's type parameters reach the hook: `S.Option` declares its value's schema.
S.Option(S.String).pipe(
  $I.annotate("MaybeWord", { description: "d", toEquivalence: ([word]) => O.makeEquivalence(word) })
)
$I.annotate(S.Option(S.String), "MaybeWord", { description: "d", toEquivalence: ([word]) => O.makeEquivalence(word) })
// A record whose hook is typed from the schema is still read key by key: a stray key and an empty description.
$I.annotate(S.Option(S.String), "MaybeWord", {
  description: "d",
  // @ts-expect-error a misspelt key beside a hook typed from the schema
  exmaples: [],
  toEquivalence: ([word]) => O.makeEquivalence(word)
})
$I.annotate(S.Option(S.String), "MaybeWord", {
  // @ts-expect-error an empty description beside a hook typed from the schema
  description: "",
  toEquivalence: ([word]) => O.makeEquivalence(word)
})
// @ts-expect-error a hook typed for another type: the schema is a word, the formatter takes a number
S.declare(isWord).pipe($I.annotate("Word", { description: "d", toFormatter: () => (n: number) => `${n}` }))
// @ts-expect-error a misspelt codec key
S.declare(isWord).pipe($I.annotate("Word", { description: "d", toCodecArbitary: () => drawWord }))
// @ts-expect-error `jsonSchema`, a key of Effect 3 that Effect 4 never reads
S.declare(isWord).pipe($I.annotate("Word", { description: "d", jsonSchema: {} }))
// @ts-expect-error `arbitrary`, a key of Effect 3 that Effect 4 never reads
S.declare(isWord).pipe($I.annotate("Word", { description: "d", arbitrary: () => drawWord }))

// A class is refused by `annotate`: it takes its name from `id`, and Effect would hand back a schema that is no
// longer the class.
// @ts-expect-error an S.Class, data-first
$I.annotate(Count, "CountAgain", { description: "d" })
// @ts-expect-error an S.Class, in a pipe
Count.pipe($I.annotate("CountAgain", { description: "d" }))
// @ts-expect-error an S.TaggedError
ShelfMissing.pipe($I.annotate("ShelfMissingAgain", { description: "d" }))
// @ts-expect-error an S.Opaque class: its own Type would be lost
Shelf.pipe($I.annotate("ShelfAgain", { description: "d" }))

// A pipeable `annotate` kept in a const, with no schema in sight, fits no schema: it would otherwise take any and
// forget its type.
const loose = $I.annotate("Word", { description: "d" })
// @ts-expect-error no schema was known where `loose` was made
S.String.pipe(loose)

// A package name is refused.
// @ts-expect-error a package name nobody wrote as a literal
Identity.make(fromSomewhere)
// @ts-expect-error not an npm name: capitals
Identity.make("@Inventory/probe")
// @ts-expect-error not an npm name: a space
Identity.make("inventory probe")
// @ts-expect-error not an npm name: an empty name after the scope
Identity.make("@inventory/")
// @ts-expect-error not an npm name: a second "/"
Identity.make("@inventory/probe/extra")
// @ts-expect-error not an npm name: a scope with no name
Identity.make("@inventory")
// @ts-expect-error not an npm name: empty
Identity.make("")
// @ts-expect-error npm refuses a tilde in a new name
Identity.make("a~b")
// @ts-expect-error a union of package names given as the type argument
Identity.make<"@a/b" | "@c/d">("@a/b")
// Past 214 characters a package name is refused for its length, at 999 too, with a reason and not TS2589.
type Small = Lowercase<Hundred>
type Small215 = `${Small}${Small}aaaaaaaaaaaaaaa`
type Small999 =
  `${Small}${Small}${Small}${Small}${Small}${Small}${Small}${Small}${Small}${Lowercase<Ten>}${Lowercase<Ten>}${Lowercase<Ten>}${Lowercase<Ten>}${Lowercase<Ten>}${Lowercase<Ten>}${Lowercase<Ten>}${Lowercase<Ten>}${Lowercase<Ten>}aaaaaaaaa`
expectTypeOf<Identity.PackageNameProblem<`${Small}${Small}aaaaaaaaaaaaaa`>>().toEqualTypeOf<never>()
expectTypeOf<
  Identity.PackageNameProblem<Small215>
>().toEqualTypeOf<"identity: npm allows at most 214 characters in a package name">()
expectTypeOf<
  Identity.PackageNameProblem<Small999>
>().toEqualTypeOf<"identity: npm allows at most 214 characters in a package name">()
declare const small215: Small215
// @ts-expect-error a package name of 215 characters
Identity.make(small215)

// Accepted: a bare npm name, and a scoped one with dots and hyphens.
expectTypeOf(Identity.make("csv").id("Row")).toEqualTypeOf<"csv/Row">()
expectTypeOf(Identity.make("@beep/repo-cli").id("Drift")).toEqualTypeOf<"@beep/repo-cli/Drift">()
expectTypeOf(Identity.make("@effect-x/a.b_c").id("Drift")).toEqualTypeOf<"@effect-x/a.b_c/Drift">()

// Context.Service with the composer's key keeps the literal in its class type; the middleware does not.
interface ProbeShape {
  readonly n: number
}
class Probe extends Context.Service<Probe, ProbeShape>()($I.id("Probe")) {}
expectTypeOf(Probe.key).toEqualTypeOf<"@inventory/probe/Probe">()
class Gate extends HttpApiMiddleware.Service<Gate>()($I.id("Gate")) {}
expectTypeOf(Gate.key).toEqualTypeOf<string>() // Effect widens it here, whatever the argument
