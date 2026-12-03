/**
 * The records `named` and `annotate` take, put on record: what a typo, an `identifier` and an empty description do
 * today. Read by `bun run scratch:check`, never run.
 */
import * as Domain from "@alchemy.run/domain"
import { pipe } from "effect/Function"
import * as S from "effect/Schema"
import { expectTypeOf } from "vitest"

import { $I } from "../../internal/identity.ts"

// `identifier: undefined`: refused, under the repository's `exactOptionalPropertyTypes: true` (tsconfig.base.json).
// Printed: TS2379 "Argument of type '{ description: string; identifier: undefined; }' is not assignable to parameter
// of type 'Described' with 'exactOptionalPropertyTypes: true' … Type 'undefined' is not assignable to type 'never'."
// Withdrawn: no hole.
// @ts-expect-error identifier: undefined, named
$I.named("Role", { description: "d", identifier: undefined })
// @ts-expect-error identifier: undefined, annotate
$I.annotate(S.String, "Word", { description: "d", identifier: undefined })

// A typo beside the description: accepted in all four signatures, and should not be. Effect's
// `Annotations.Annotations` declares `readonly [x: string]: unknown` (effect/Schema.ts:19096), so any key fits
// `SchemaExtras`; and `named`'s `Extras extends Described` is generic, so no excess-property check runs. The typo
// travels into the record and its literal type: `$I.named` keeps `desciption: "e"`.
// Close in the type (Proposed: OnlyKnown, checked against the keys the interfaces name, index signature dropped).
expectTypeOf($I.named("Role", { description: "d", desciption: "e" }).desciption).toEqualTypeOf<"e">()
expectTypeOf($I.named({ description: "d", desciption: "e" })("Role").desciption).toEqualTypeOf<"e">()
expectTypeOf($I.annotate(S.String, "Word", { description: "d", exmaples: ["x"] }).Type).toEqualTypeOf<string>()
expectTypeOf(S.String.pipe($I.annotate("Word", { description: "d", exmaples: ["x"] })).Type).toEqualTypeOf<string>()
// The cost of that typo: `examples` was meant, so the examples are never checked against the schema's type.
expectTypeOf(S.String.pipe($I.annotate("Word", { description: "d", exmaples: [1] })).Type).toEqualTypeOf<string>()
// @ts-expect-error spelled right, the same examples are refused: the check the typo skipped
S.String.pipe($I.annotate("Word", { description: "d", examples: [1] }))

// The description itself misspelled: refused in every signature, since `description` is required. No hole.
// @ts-expect-error desciption instead of description
$I.named("Role", { desciption: "d" })
// @ts-expect-error in the pipe
S.String.pipe($I.annotate("Word", { desciption: "d" }))

// A regression `named` brings: `@alchemy.run/domain`'s own `Annotations` has no index signature, so a command
// written plainly refuses a typo; the same record through `$I.named` is no longer a fresh literal, and the block
// takes it. (Under `bun run scratch:check` the makers candidate augments the library's `Annotations` with
// `identifier` and `title` for the whole program; `desciption` is in no augmentation.)
class Done extends Domain.Event("Done", {}, $I.named("Done", { description: "d" })) {}
export class Plain extends Domain.Command(
  "Plain",
  { input: {}, events: [Done] },
  // @ts-expect-error a typo, written plainly: the library refuses it
  { description: "d", desciption: "e" }
) {}
export class Through extends Domain.Command(
  "Through",
  { input: {}, events: [Done] },
  $I.named("Through", { description: "d", desciption: "e" }) // accepted, and should not be
) {}

// An empty description: accepted, and should not be under "a description is required by the type". Close in the
// type for `named` (its `Extras` is a const literal); `annotate` needs its record made generic first (Proposed).
expectTypeOf($I.named("Role", { description: "" }).description).toEqualTypeOf<"">()
expectTypeOf(pipe(S.String, $I.annotate("Word", { description: "" })).Type).toEqualTypeOf<string>()

// A title of the caller's own: accepted, as the decision "the composer adds no title" allows. No hole.
expectTypeOf($I.named("Role", { description: "d", title: "Role" }).title).toEqualTypeOf<"Role">()
