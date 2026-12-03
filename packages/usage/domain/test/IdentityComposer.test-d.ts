/**
 * What the type-checker holds of `@beep/identity-next`'s composer where that package cannot look: a `LiteralKit`'s
 * statics kept in the type, and the ontology pointer's keys (`term`, `path`, `noTerm`, declared to Effect's
 * annotations by `@beep/vocabulary`'s `Pointer.ts`) accepted in a record, a misspelt one still refused. Read by the
 * package's type-check, never run: vitest runs only `*.test.ts`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { expectTypeOf } from "vitest"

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
