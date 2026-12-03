/**
 * Type-level evidence, checked by `bun run scratch:check`: the literal types kept, and each misuse refused at the call
 * (every `@ts-expect-error` fails by itself once its call compiles).
 *
 * @packageDocumentation
 */
import * as Identity from "./Identity.ts"
import { $I } from "./internal/identity.ts"
import { Cash, Payment, Suppliers, ShelfPair, Unit } from "./scenarios.ts"

type Equals<X, Y> = (<T>() => T extends X ? 1 : 2) extends <T>() => T extends Y ? 1 : 2 ? true : false
type Expect<T extends true> = T

// Literal types are kept ---------------------------------------------------------------------------------------------

export const itemId = $I.id("Item")
export type ItemIdIsLiteral = Expect<Equals<typeof itemId, "@inventory/probe/Item">>

export type PackageNameIsLiteral = Expect<Equals<typeof $I.packageName, "@inventory/probe">>

/** `Context.Service` keeps the key's literal type, as it does for a literal argument. */
export type ServiceKeyIsLiteral = Expect<Equals<typeof Suppliers.key, "@inventory/probe/Suppliers">>

export const unitNamed = $I.named("Unit", { description: "How an item is counted" })
export type NamedIdentifierIsLiteral = Expect<Equals<typeof unitNamed.identifier, "@inventory/probe/Unit">>
export type NamedKeepsDescription = Expect<Equals<typeof unitNamed.description, "How an item is counted">>

export const lateNamed = $I.named({ description: "Data-last" })("Late")
export type DataLastIsLiteral = Expect<Equals<typeof lateNamed.identifier, "@inventory/probe/Late">>

export type FactoryKeyIsLiteral = Expect<Equals<typeof ShelfPair.key, "@inventory/probe/ShelfPair">>

/** The statics survive, by type: the kit's `Enum` and the tagged union's `cases`. */
export type KitEnumSurvives = Expect<Equals<typeof Unit.Enum.kg, "kg">>
export type TaggedCasesSurvive = Expect<Equals<typeof Payment.cases.Cash, typeof Cash>>

/** A composer for an unscoped package. */
export const unscoped = Identity.make("csv-reader")
export type UnscopedIsLiteral = Expect<Equals<ReturnType<typeof unscoped.id<"Row">>, "csv-reader/Row">>

// Misuse is refused --------------------------------------------------------------------------------------------------

// @ts-expect-error -- an empty name
$I.id("")
// @ts-expect-error -- a name with a "/"
$I.id("Sub/Item")
// @ts-expect-error -- a name with a space
$I.id("Two words")
declare const someName: string
// @ts-expect-error -- a widened string: the law could not read it
$I.id(someName)
// @ts-expect-error -- an annotation with no description
$I.named("NoWords", {})
// @ts-expect-error -- an annotation that brings its own identifier
$I.named("Own", { description: "d", identifier: "elsewhere" })
// @ts-expect-error -- a named annotation's name is held to the same rule
$I.named("a/b", { description: "d" })

// @ts-expect-error -- not an npm name: capitals
Identity.make("@inventory/Probe")
// @ts-expect-error -- not an npm name: a capital scope
Identity.make("@Inventory/probe")
// @ts-expect-error -- not an npm name: a second "/"
Identity.make("@inventory/probe/extra")
// @ts-expect-error -- not an npm name: empty
Identity.make("")
// @ts-expect-error -- not an npm name: an empty scope
Identity.make("@/probe")
// @ts-expect-error -- not an npm name: starts with "."
Identity.make(".probe")
declare const somepackage: string
// @ts-expect-error -- a widened string: the law compares the literal with package.json
Identity.make(somepackage)
