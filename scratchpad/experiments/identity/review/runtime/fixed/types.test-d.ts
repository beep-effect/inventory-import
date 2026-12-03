/**
 * What the type-checker holds of the chosen design: literal types kept, and each misuse refused. Read by
 * `bun run scratch:check`, never run.
 */
import * as Context from "effect/Context"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import * as S from "effect/Schema"
import { expectTypeOf } from "vitest"

import * as Identity from "./Identity.ts"
import { $I } from "./internal/identity.ts"
import { Shelves, StoreOnly, Verbose, Zone } from "./scenarios.ts"

// Literal types are kept where Effect keeps them: the identifier, a service's key, the record's identifier.
expectTypeOf($I.id("Role")).toEqualTypeOf<"@inventory/probe/Role">()
expectTypeOf(Shelves.key).toEqualTypeOf<"@inventory/probe/Shelves">()
expectTypeOf(StoreOnly.key).toEqualTypeOf<string>() // HttpApiMiddleware.Service types its static key as `string`
expectTypeOf(Verbose.key).toEqualTypeOf<string>() // Context.Reference types its key as `string`: Effect's, not ours
expectTypeOf($I.named("Role", { description: "d" }).identifier).toEqualTypeOf<"@inventory/probe/Role">()
expectTypeOf($I.named("Role", { description: "d" }).description).toEqualTypeOf<"d">()

// A schema's statics survive in the type as at run time.
expectTypeOf(Zone.Enum.cold).toEqualTypeOf<"cold">()

// The smallest type a factory receives: any package's composer is one.
expectTypeOf($I).toExtend<Identity.Composer>()

// The composer says which package it names for.
expectTypeOf($I.packageName).toEqualTypeOf<"@inventory/probe">()

// A refusal carries its reason: the compiler prints the sentence, not `never`.
expectTypeOf<Identity.NameProblem<"">>().toEqualTypeOf<"identity: a name is not empty">()
expectTypeOf<Identity.NameProblem<"a/b">>().toEqualTypeOf<"identity: a name is one segment, with no /">()
expectTypeOf<Identity.NameProblem<"a b">>().toEqualTypeOf<"identity: a name holds no white space">()
expectTypeOf<Identity.NameProblem<string>>().toEqualTypeOf<"identity: a name is a string literal">()
expectTypeOf<Identity.NameProblem<"Role">>().toEqualTypeOf<never>()
expectTypeOf<Identity.PackageNameProblem<"@inventory/probe">>().toEqualTypeOf<never>()
expectTypeOf<Identity.PackageNameProblem<string>>().toEqualTypeOf<"identity: the package name is a string literal">()

// Misuse is refused.
declare const fromSomewhere: string
// @ts-expect-error a name nobody wrote as a literal
$I.id(fromSomewhere)
// @ts-expect-error a package name nobody wrote as a literal
Identity.make(fromSomewhere)
// @ts-expect-error a name with white space
$I.id("Shelf Count")
// @ts-expect-error an empty name
$I.id("")
// @ts-expect-error a name with a "/"
$I.id("Shelf/Count")
// @ts-expect-error a name with a "/", in a record
$I.named("a/b", { description: "d" })
// @ts-expect-error no description
$I.named("Role", {})
// @ts-expect-error an identifier of the caller's own
$I.named("Role", { description: "d", identifier: "Role" })
// @ts-expect-error no description on a schema either
S.String.pipe($I.annotate("Word", {}))
// @ts-expect-error a description that is not text
$I.annotate(S.String, "Word", { description: 1 })
// @ts-expect-error examples of the wrong type for the schema
$I.annotate(S.String, "Word", { description: "d", examples: [1] })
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

// Accepted: a bare npm name, and a scoped one with dots and hyphens.
expectTypeOf(Identity.make("csv").id("Row")).toEqualTypeOf<"csv/Row">()
expectTypeOf(Identity.make("@beep/repo-cli").id("Drift")).toEqualTypeOf<"@beep/repo-cli/Drift">()

// Context.Service with the composer's key keeps the literal in its class type; the middleware does not.
interface ProbeShape {
  readonly n: number
}
class Probe extends Context.Service<Probe, ProbeShape>()($I.id("Probe")) {}
expectTypeOf(Probe.key).toEqualTypeOf<"@inventory/probe/Probe">()
class Gate extends HttpApiMiddleware.Service<Gate>()($I.id("Gate")) {}
expectTypeOf(Gate.key).toEqualTypeOf<string>() // Effect widens it here, whatever the argument

// Added by the runtime lane (fix 2): a class is refused by `annotate`, data-first and in a pipe, since what comes
// back has none of its statics at run time.
class Kept extends S.Class<Kept, { readonly brand: unique symbol }>($I.id("Kept"))({ n: S.Finite }, { description: "d" }) {}
class Wrapped extends S.Opaque<Wrapped, { readonly brand: unique symbol }>()(S.Struct({ n: S.Finite })) {}
// @ts-expect-error an S.Class, data-first
$I.annotate(Kept, "Kept", { description: "d" })
// @ts-expect-error an S.Class, in a pipe
Kept.pipe($I.annotate("Kept", { description: "d" }))
// @ts-expect-error an S.Opaque class, data-first
$I.annotate(Wrapped, "Wrapped", { description: "d" })
// A plain schema, and the inner schema of an S.Opaque class, still are not.
expectTypeOf($I.annotate(S.Struct({ n: S.Finite }), "Plain", { description: "d" }).fields.n).toEqualTypeOf<S.Finite>()
