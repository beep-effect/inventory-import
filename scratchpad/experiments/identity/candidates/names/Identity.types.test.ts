// Type-level checks: the literal types flow, and misuse does not compile. Each `@ts-expect-error` fails by itself
// once its line compiles, so a check that stops refusing is caught. The one run-time test keeps vitest honest.
import { describe, expect, it } from "@effect/vitest"
import type * as Context from "effect/Context"
import * as S from "effect/Schema"

import * as Identity from "./Identity.ts"
import { $I } from "./internal/identity.ts"
import type { ContractedSupplier, Gate, Shelves, Supplier, Verbose } from "./scenarios.ts"

/** `true` only when `A` and `B` are the same type. */
type Equals<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false

/** Compiles only when given `true`. */
const assertType = <T extends true>(_: T): T => _

// Literal types are kept.
assertType<Equals<typeof $I.package, "@inventory/probe">>(true)
assertType<Equals<ReturnType<typeof $I<"Bin">>["id"], "@inventory/probe/Bin">>(true)
assertType<Equals<ReturnType<typeof $I<"Bin">>["name"], "Bin">>(true)
assertType<Equals<typeof Shelves.key, "@inventory/probe/Shelves">>(true)
// HttpApiMiddleware.Service widens its key to `string`: Effect's own signature.
assertType<Equals<typeof Gate.key, string>>(true)
// Context.Reference widens its key to `string`: Effect's own signature, not the composer's.
assertType<Equals<typeof Verbose, Context.Reference<boolean>>>(true)
// S.Class widens its identifier to `string`: Effect's own signature as well.
assertType<Equals<typeof Supplier.identifier, string>>(true)
assertType<Equals<typeof ContractedSupplier.identifier, string>>(true)

// The record's types: the identifier and the title are literals, the extras kept as given.
const record = $I("Thing").annotations({ description: "d", httpApiStatus: 409 })
assertType<Equals<typeof record.identifier, "@inventory/probe/Thing">>(true)
assertType<Equals<typeof record.title, "Thing">>(true)
assertType<Equals<typeof record.httpApiStatus, 409>>(true)
const titled = $I("Thing").annotations({ description: "d", title: "A thing" })
assertType<Equals<typeof titled.title, "A thing">>(true)

// The smallest type a factory needs.
const takesName = (name: Identity.Name) => name.id
const takesNamer = (namer: Identity.Namer) => namer("X").id
takesName($I("Bin"))
takesNamer($I)

// Misuse is refused.
// @ts-expect-error an empty name
$I("")
// @ts-expect-error a name with a slash: nothing comes between the package and the name
$I("Shelf/Count")
// @ts-expect-error a name with a space
$I("Shelf Count")
// @ts-expect-error a name that is not a literal
$I("Shelf" as string)
// @ts-expect-error a record with no description
$I("Thing").annotations({ title: "x" })
// @ts-expect-error a record that names its own identifier
$I("Thing").annotations({ description: "d", identifier: "@inventory/probe/Other" })
// @ts-expect-error an annotator with no description
S.String.pipe($I("Thing").annotate({ title: "x" }))
// @ts-expect-error an annotator whose example is not a value of the schema
S.String.pipe($I("Thing").annotate({ description: "d", examples: [1] }))
// @ts-expect-error a package name with capitals
Identity.make("@inventory/Probe")
// @ts-expect-error a package name with a space
Identity.make("inventory probe")
// @ts-expect-error a scope with no name after it
Identity.make("@inventory/")
// @ts-expect-error a package name with two slashes
Identity.make("@inventory/probe/extra")
// @ts-expect-error an unscoped name with a slash
Identity.make("inventory/probe")
// @ts-expect-error a package name led by a dot
Identity.make(".probe")
// @ts-expect-error a package name that is not a literal
Identity.make("@inventory/probe" as string)

describe("types", () => {
  it("accepts an npm name with or without a scope", () => {
    expect(Identity.make("probe")("X").id).toBe("probe/X")
    expect(Identity.make("@beep/csv")("Row").id).toBe("@beep/csv/Row")
  })
})
