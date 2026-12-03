/**
 * What the type-checker holds of `@beep/identity-next`'s composer where that package cannot look: a `LiteralKit`'s
 * statics kept in the type, and the ontology pointer's keys (`term`, `path`, `noTerm`, declared to Effect's
 * annotations by `@beep/vocabulary`'s `Pointer.ts`) accepted in a record, a misspelt one still refused; and the
 * record `named` makes, typed `Identity.Annotation`, handed to a block maker and to a wire side, a misspelt key of the
 * domain library refused inside a block. Read by the package's type-check, never run: vitest runs only `*.test.ts`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"
import { expectTypeOf } from "vitest"

import type * as Identity from "@beep/identity-next/Identity"

import { aboutClass, aboutPath, noTerm } from "@inventory/kernel/TermsPointer"

import { $I } from "./identityProbe.ts"
import { Zone } from "./identityScenarios.ts"

// A schema's statics survive in the type as at run time.
expectTypeOf(Zone.Enum.cold).toEqualTypeOf<"cold">()

// A record spreading the real helpers' results is accepted, as `Membership` and the kernel's members write them.
S.Struct({ name: S.String }).pipe($I.annotate("Membership", { description: "d", ...noTerm("screen") }))
S.Struct({ name: S.String }).pipe($I.annotate("Partner", { description: "d", ...noTerm("deferred", "party") }))
S.Struct({ name: S.String }).pipe($I.annotate("Person", { description: "d", ...aboutClass("inv:Person") }))
S.String.pipe(
  $I.annotate("MemberName", {
    description: "d",
    ...aboutPath([{ property: "inv:membershipOf", node: "inv:Person" }, { property: "inv:name" }])
  })
)

// A key the composer's record does not know is still refused beside them.
// @ts-expect-error a misspelt pointer key
S.String.pipe($I.annotate("Word", { description: "d", trem: "inv:Person" }))

// The record `named` returns is a `Domain.Annotations`: the call's result is not a fresh literal, so the extra key
// `identifier` is no excess property, and `description` overlaps the weak type.
expectTypeOf($I.named("Bin", { description: "d" })).toExtend<Domain.Annotations>()
expectTypeOf(
  $I.named("BinFull", { description: "d", httpApiStatus: 409 }).identifier
).toEqualTypeOf<"@inventory/probe/BinFull">()

// A key the domain library reads passes through `named`, and a misspelt one is refused as it is written plainly: the
// composer checks its record against the keys of Effect's declaration annotations and the library's own.
class Cached extends Domain.Command(
  "Cached",
  { input: { bin: S.String } },
  $I.named("Cached", { description: "d", httpApiCacheControl: "private" })
) {}
expectTypeOf(Cached.tag).toEqualTypeOf<"Cached">()

class Misspelt extends Domain.Command(
  "Misspelt",
  { input: { bin: S.String } },
  // @ts-expect-error not a key the library reads: `httpApiCacheControl` has one l
  $I.named("Misspelt", { description: "d", httpApiCacheControll: "private" })
) {}
expectTypeOf(Misspelt.tag).toEqualTypeOf<"Misspelt">()

// A factory that takes the record `named` made, typed `Identity.Annotation`, hands it to a maker: the type is one the
// makers take, as a record, beside Effect's own wire-side annotation.
const eventNamedBy = (annotation: Identity.Annotation) => Domain.Event("Ev", {}, annotation)
const rejectionNamedBy = (annotation: Identity.Annotation) => Domain.Rejection("Rj", {}, annotation)
const wireNamedBy = (annotation: Identity.Annotation) => S.String.pipe(S.annotateEncoded(annotation))
expectTypeOf(eventNamedBy($I.named("Ev", { description: "d" })).tag).toEqualTypeOf<"Ev">()
expectTypeOf(rejectionNamedBy($I.named("Rj", { description: "d" })).tag).toEqualTypeOf<"Rj">()
expectTypeOf(wireNamedBy($I.named("Wire", { description: "d" })).Type).toEqualTypeOf<string>()
