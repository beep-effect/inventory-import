/**
 * Type-level assertions of the makers candidate: literal keys kept, each maker's result equal to Effect's own call's,
 * and misuse refused. Only type-checked (`bun run scratch:check`); vitest does not run a `.test-d.ts` file.
 */
import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"

import * as Identity from "./Identity.ts"
import { $I } from "./internal/identity.ts"
import type { Counter, FullShelfGuard, Placement, Side } from "./scenarios.ts"
import { ShelfFull } from "./scenarios.ts"

type Equals<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
type Expect<T extends true> = T

// Literal keys and identifiers survive.
export type IdIsLiteral = Expect<Equals<ReturnType<typeof $I.id<"Shelf">>, "@inventory/probe/Shelf">>
export type ServiceKeyIsLiteral = Expect<Equals<Counter["key"], "@inventory/probe/Counter">>
export type MiddlewareKeyIsLiteral = Expect<Equals<FullShelfGuard["key"], "@inventory/probe/FullShelfGuard">>
export type PackageIsLiteral = Expect<Equals<typeof $I.package, "@inventory/probe">>

// Each maker returns what Effect's own call returns (the classes are compared before a class extends them).
interface Foo {
  readonly _: unique symbol
}
interface FooShape {
  readonly n: number
}
type Brand = { readonly brand: unique symbol }

const classViaMaker = $I.Class<Foo, Brand>("Foo")({ a: S.String }, { description: "d" })
const classViaEffect = S.Class<Foo, Brand>("@inventory/probe/Foo")({ a: S.String })
export type ClassFieldsSame = Expect<Equals<typeof classViaMaker, typeof classViaEffect>>

const structViaMaker = $I.Class<Foo, Brand>("Foo")(S.Struct({ a: S.String }), { description: "d" })
const structViaEffect = S.Class<Foo, Brand>("@inventory/probe/Foo")(S.Struct({ a: S.String }))
export type ClassStructSame = Expect<Equals<typeof structViaMaker, typeof structViaEffect>>

const errorViaMaker = $I.TaggedError<Foo, Brand>()("Foo", { a: S.String }, { description: "d" })
const errorViaEffect = S.TaggedError<Foo, Brand>("@inventory/probe/Foo")("Foo", { a: S.String })
export type TaggedErrorSame = Expect<Equals<typeof errorViaMaker, typeof errorViaEffect>>

const opaqueViaMaker = $I.Opaque<Foo, Brand>("Foo")(S.Struct({ a: S.String }), { description: "d" })
const opaqueViaEffect = S.Opaque<Foo, Brand>()(S.Struct({ a: S.String }))
export type OpaqueSame = Expect<Equals<typeof opaqueViaMaker, typeof opaqueViaEffect>>

const serviceViaMaker = $I.Service<Foo, FooShape>()("Foo")
const serviceViaEffect = Context.Service<Foo, FooShape>()("@inventory/probe/Foo")
export type ServiceSame = Expect<Equals<typeof serviceViaMaker, typeof serviceViaEffect>>

declare const made: Effect.Effect<FooShape>
const serviceMakeViaMaker = $I.Service<Foo, FooShape>()("Foo", { make: made })
const serviceMakeViaEffect = Context.Service<Foo, FooShape>()("@inventory/probe/Foo", { make: made })
export type ServiceWithMakeSame = Expect<Equals<typeof serviceMakeViaMaker, typeof serviceMakeViaEffect>>

const middlewareViaMaker = $I.Middleware<Foo>()("Foo", { error: ShelfFull })
const middlewareViaEffect = HttpApiMiddleware.Service<Foo>()("@inventory/probe/Foo", { error: ShelfFull })
export type MiddlewareSame = Expect<Equals<typeof middlewareViaMaker, typeof middlewareViaEffect>>

const referenceViaMaker = $I.Reference<number>()("Foo", { defaultValue: () => 1 })
const referenceViaEffect = Context.Reference<number>("@inventory/probe/Foo", { defaultValue: () => 1 })
export type ReferenceSame = Expect<Equals<typeof referenceViaMaker, typeof referenceViaEffect>>

// Statics survive annotation, in the types.
export type LiteralKitStatics = Expect<Equals<(typeof Side)["Enum"]["left"], "left">>
export type TaggedUnionStatics = Expect<Equals<(typeof Placement)["discriminants"], readonly ["floor", "rack"]>>

// A composer of any package is a Namer.
export const namer: Identity.Namer = $I

// Misuse is refused.
// @ts-expect-error an empty name
$I.id("")
// @ts-expect-error a name holds no "/"
$I.id("Shelf/Code")
// @ts-expect-error a name holds no space
$I.annotate("Shelf Code", { description: "d" })
// @ts-expect-error the description is required
$I.annotation("Shelf", {})
// @ts-expect-error the description is required on a class
$I.Class<Foo, Brand>("Foo")({ a: S.String }, {})
// @ts-expect-error a tag is a name too
$I.TaggedError<Foo, Brand>()("Bad/Tag", {}, { description: "d" })
// @ts-expect-error not an npm name: capitals
Identity.make("@Inventory/probe")
// @ts-expect-error not an npm name: a scope with no name
Identity.make("@inventory")
// @ts-expect-error not an npm name: two slashes
Identity.make("@inventory/probe/extra")
// @ts-expect-error not an npm name: empty
Identity.make("")
// @ts-expect-error a widened string is not a package name
Identity.make("@inventory/probe" as string)
